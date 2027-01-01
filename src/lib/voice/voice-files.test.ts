import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { KEY_LETTERS, PIECE, pieceName, readClips, readStretch } from "./voice-files.ts";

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
  for (const lang of ["de", "en", "fr", "es", "hy", "ja", "ko"]) {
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
