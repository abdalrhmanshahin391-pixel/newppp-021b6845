/**
 * Puts the words of a newer drawing of the same guide into the document the learner is reading:
 * the translations of the next slide arrive after the page is open, and drawing the frame again
 * would lose the page, the scroll and the selection. Only the pieces whose words changed are
 * touched. (The two drawings are the same page in other words, so their pieces pair up by order.)
 */
const PIECES = "[data-seg],.slide-title,col";
const ATTRIBUTES = ["lang", "dir", "style", "data-wait", "data-sound"];

/**
 * `hold`: what the learner has selected. A piece it touches keeps its words until it is let go
 * ("held": call again then). "other": not the same page, draw it again.
 */
export function patchGuide(
  doc: Document,
  html: string,
  hold: Range | null,
): "same" | "changed" | "held" | "other" {
  const next = new DOMParser().parseFromString(html, "text/html");
  const now = [...doc.querySelectorAll<HTMLElement>(PIECES)];
  const then = [...next.querySelectorAll<HTMLElement>(PIECES)];
  if (
    now.length !== then.length ||
    now.some((piece, i) => piece.dataset.seg !== then[i].dataset.seg)
  )
    return "other";
  let changed = false;
  let held = false;
  now.forEach((piece, i) => {
    const words = piece.innerHTML !== then[i].innerHTML;
    const attributes = ATTRIBUTES.filter(
      (name) => piece.getAttribute(name) !== then[i].getAttribute(name),
    );
    if (!words && !attributes.length) return;
    if (hold?.intersectsNode(piece)) {
      held = true;
      return;
    }
    changed = true;
    for (const name of attributes) {
      const value = then[i].getAttribute(name);
      if (value === null) piece.removeAttribute(name);
      else piece.setAttribute(name, value);
    }
    if (words)
      piece.replaceChildren(...[...then[i].childNodes].map((node) => doc.importNode(node, true)));
  });
  return held ? "held" : changed ? "changed" : "same";
}
