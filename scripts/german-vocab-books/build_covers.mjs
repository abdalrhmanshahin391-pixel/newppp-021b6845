// Draws the vocabulary books' covers: public/book-covers/<slug>.webp, 800 x 1200. No words on
// them (the owner's wish, Dec 2026): a cloth-bound book with gold lines and a picture in an arched
// opening. The title is shown by the page next to the book.
//
// Run from the repository root:  node --experimental-strip-types scripts/german-vocab-books/build_covers.mjs
// Needs @resvg/resvg-js and sharp, which are not dependencies of the site: install them anywhere
// and point COVER_TOOLS at that folder.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { COVERS } from "./covers/scenes.mjs";

const require = createRequire(resolve(process.env.COVER_TOOLS || ".", "package.json"));
const { Resvg } = require("@resvg/resvg-js");
const sharp = require("sharp");

for (const [slug, draw] of Object.entries(COVERS)) {
  const png = new Resvg(draw(), { fitTo: { mode: "width", value: 1600 } }).render().asPng();
  const info = await sharp(png)
    .resize(800, 1200)
    .webp({ quality: 84, effort: 6 })
    .toFile(resolve("public/book-covers", `${slug}.webp`));
  console.log(slug, info.size);
}
