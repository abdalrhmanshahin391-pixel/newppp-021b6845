#!/usr/bin/env node
// Lists every place in the built browser files that names a service behind Uzywa (an AI or voice
// provider, a model). Run after `bun run build`:
//   node scripts/check-public-bundle.mjs [.output/public]
// With --strict it exits 1 when a name is found outside the libraries that cannot hide theirs
// (the voice call's own client libraries), so it can gate a release.
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const root = args.find((a) => !a.startsWith("--")) ?? ".output/public";
const WORDS =
  /groq|cartesia|soniox|openai|gemini|pipecat|modal\.run|gpt-oss|gpt-4o|llama|sonic-3|stt-rt|elevenlabs|deepgram/gi;
// The voice call runs on these libraries; their own code names them and cannot be renamed.
const LIBRARY_ONLY = /pipecat|daily/i;

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (/\.(m?js|css|html|json|map|txt|webmanifest)$/.test(entry.name)) yield full;
  }
}

try {
  await stat(root);
} catch {
  console.error(`No build at ${root}. Run the build first.`);
  process.exit(2);
}

let blocking = 0;
for await (const file of files(root)) {
  if (file.endsWith(".map")) {
    console.log(`${file}: source map in the public build`);
    blocking++;
    continue;
  }
  const text = await readFile(file, "utf8");
  const counts = new Map();
  for (const match of text.matchAll(WORDS)) {
    const word = match[0].toLowerCase();
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  if (!counts.size) continue;
  const found = [...counts].map(([w, n]) => `${w}×${n}`).join(", ");
  const onlyLibrary = [...counts.keys()].every((w) => LIBRARY_ONLY.test(w));
  console.log(`${path.relative(root, file)}: ${found}${onlyLibrary ? " (voice library)" : ""}`);
  if (!onlyLibrary) blocking++;
}
console.log(blocking ? `\n${blocking} file(s) name a service.` : "\nNo service names outside the voice library.");
if (strict && blocking) process.exit(1);
