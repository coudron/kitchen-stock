/**
 * Rebuilds the app's icon files from src/app/icon.svg. Run it after changing
 * that drawing: `node scripts/make-icons.mjs`. Uses sharp, which Next.js installs.
 *
 * - src/app/favicon.ico     browser tabs that do not take an SVG
 * - src/app/apple-icon.png  iPhone and iPad home screen
 * - public/icons/*.png      Android home screen (listed in src/app/manifest.ts)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const BACKGROUND = "#059669";
const source = readFileSync("src/app/icon.svg", "utf8");
const mark = source.match(/<g id="mark">([\s\S]*?)<\/g>/)?.[1];
if (!mark) throw new Error('src/app/icon.svg needs a <g id="mark"> group.');

// Phones round the corners themselves, so their icons fill the whole square
// and keep the drawing inside the middle 80% that no mask cuts into.
const fullBleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${BACKGROUND}"/>
  <g transform="translate(32 32) scale(0.8) translate(-32 -32)">${mark}</g>
</svg>`;

const png = (svg, size) => sharp(Buffer.from(svg), { density: (72 * size) / 16 }).resize(size, size).png().toBuffer();

/** A .ico file is a small directory followed by ordinary PNG images. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

const tabSizes = [16, 32, 48];
writeFileSync("src/app/favicon.ico", ico(await Promise.all(tabSizes.map(async (size) => ({ size, data: await png(source, size) })))));
writeFileSync("src/app/apple-icon.png", await png(fullBleed, 180));
mkdirSync("public/icons", { recursive: true });
for (const size of [192, 512]) writeFileSync(`public/icons/icon-${size}.png`, await png(fullBleed, size));
console.log("Wrote favicon.ico, apple-icon.png and public/icons/icon-192.png, icon-512.png");
