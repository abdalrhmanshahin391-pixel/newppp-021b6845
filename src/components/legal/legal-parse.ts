/** Turns a legal document from legal-content.ts into sections LegalPage can lay out. */
export type LegalBlock = { kind: "p" | "li"; text: string };
export type LegalSection = { id: string; number: string; title: string; blocks: LegalBlock[] };
export type LegalDoc = { updated: string | null; intro: LegalBlock[]; sections: LegalSection[] };

const HEADING = /^(\d{1,2})\.\s+(.{2,80})$/;

export function parseLegal(content: string): LegalDoc {
  const doc: LegalDoc = { updated: null, intro: [], sections: [] };
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const updated = /^Last updated:\s*(.+)$/i.exec(line);
    if (updated && !doc.updated && !doc.sections.length && !doc.intro.length) {
      doc.updated = updated[1];
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading && !/[.:;]$/.test(heading[2])) {
      doc.sections.push({
        id: `section-${heading[1]}`,
        number: heading[1],
        title: heading[2],
        blocks: [],
      });
      continue;
    }
    const block: LegalBlock = line.startsWith("- ")
      ? { kind: "li", text: line.slice(2) }
      : { kind: "p", text: line };
    (doc.sections.at(-1)?.blocks ?? doc.intro).push(block);
  }
  return doc;
}
