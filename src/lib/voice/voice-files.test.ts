import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  clipUrl,
  KEY_LETTERS,
  PIECE,
  pieceName,
  readClips,
  readStretch,
  VOICE_FILES,
} from "./voice-files.ts";

test("a stretch is read only when it makes sense and stays inside one piece", () => {
  assert.deepEqual(readStretch("0-99"), [0, 99]);
  assert.deepEqual(readStretch(`${PIECE}-${2 * PIECE - 1}`), [PIECE, 2 * PIECE - 1]);
  for (const bad of ["", "9-1", "0-", "-5-9", "0-99,200-300", "../x", `0-${PIECE}`, "1e3-2e3"])
    assert.equal(readStretch(bad), null, bad);
  assert.equal(pieceName("clips-de", 2 * PIECE + 5), "shadowing/v2/clips-de-02.mp3");
});

test("the list gives each clip its place, with the room before a cut left out", () => {
  const clips = readClips("aaaaaaa 100\nbbbbbbb 50\n- 20\nccccccc 7");
  assert.deepEqual(
    [...clips],
    [
      ["aaaaaaa", [0, 99]],
      ["bbbbbbb", [100, 149]],
      ["ccccccc", [170, 176]],
    ],
  );
});

test("every recording that the site lists can be asked for", () => {
  for (const lang of ["de", "en"]) {
    const file = new URL(`../../../public/voice/${lang}.txt`, import.meta.url);
    assert.ok(existsSync(file));
    const clips = readClips(readFileSync(file, "utf8"));
    assert.ok(clips.size > 8000, `${clips.size} clips`);
    for (const [key, [from, to]] of clips) {
      assert.equal(key.length, KEY_LETTERS);
      assert.ok(readStretch(`${from}-${to}`), `${key} crosses a cut`);
    }
  }
});

test("each file names its own release, and the German and English ones stay where they are", () => {
  assert.equal(VOICE_FILES["clips-de"], "shadowing-voice-v1/clips-de.bin");
  assert.equal(VOICE_FILES["model-en"], "shadowing-voice-v1/en.onnx");
  for (const place of Object.values(VOICE_FILES))
    assert.match(place, /^[a-z]+-voice-v\d+\/[a-z0-9-]+\.(bin|onnx)$/);
});

test("Armenian: a listed clip has an address, one that is not recorded has none", async () => {
  const real = globalThis.fetch;
  let lists = 0;
  globalThis.fetch = (async (address: string) => {
    lists += 1;
    return address === "/voice/hy.txt"
      ? new Response("abcdefg 100\nhijklmn 50")
      : new Response("", { status: 404 });
  }) as typeof fetch;
  try {
    assert.equal(await clipUrl("hijklmnopq", "hy"), "/api/voice/clips-hy-1/100-149");
    assert.equal(await clipUrl("zzzzzzzzzz", "hy"), null);
    assert.equal(lists, 1);
    // No list at all (nothing recorded yet) is the same as "not recorded".
    assert.equal(await clipUrl("hijklmnopq", "en"), null);
  } finally {
    globalThis.fetch = real;
  }
});
