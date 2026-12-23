// Asks the live site to copy every piece of the free voice's files into its own storage.
//   node scripts/voice-library/keep.mjs https://uzywa.com
import { PIECE, VOICE_FILES } from "../../src/lib/voice/voice-files.ts";

const site = process.argv[2];
const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const ask = async (file, from) => {
  const answer = await fetch(`${site}/api/voice/${file}/${from}-${from}?keep=1`).catch(() => null);
  return `${answer?.status ?? 0} ${(await answer?.text().catch(() => ""))?.slice(0, 30) ?? ""}`;
};

// "there": the site has read the same bytes back from its own copy.
while (!/^200 there/.test(await ask("clips-de", 0))) {
  console.log("the live site does not have it yet");
  await wait(300);
}
let failed = 0;
for (const file of Object.keys(VOICE_FILES))
  for (let from = 0; ; from += PIECE) {
    let said = "";
    for (let i = 0; i < 4 && !said.startsWith("200"); i++) {
      if (i) await wait(i * 5);
      said = await ask(file, from);
    }
    if (said.startsWith("404")) break;
    if (!said.startsWith("200")) failed += 1;
    console.log(file, from, said);
  }
console.log(failed ? `${failed} pieces are missing: run it again` : "all of it is in the storage");
process.exitCode = failed ? 1 : 0;
