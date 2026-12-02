import { readFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

/**
 * Renders the icon set from assets/icon.svg.
 *
 * Run after editing the SVG: npx tsx scripts/generate-icons.ts
 *
 * Manifest icons go to public/ (referenced by src/app/manifest.ts); the tab
 * and Apple touch icons go to src/app/ where Next picks them up by filename
 * convention and emits the link tags itself.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const SVG = path.join(ROOT, "assets", "icon.svg");
const PUBLIC = path.join(ROOT, "public");
const APP = path.join(ROOT, "src", "app");

async function main() {
  const svg = await readFile(SVG);

  for (const size of [192, 512]) {
    await sharp(svg)
      .resize(size, size)
      .png()
      .toFile(path.join(PUBLIC, `icon-${size}.png`));
    console.log(`wrote icon-${size}.png`);
  }

  // Maskable: safe zone is the central 80%, so inset the artwork.
  const MASKABLE = 512;
  const inset = Math.round(MASKABLE * 0.14);
  const artwork = await sharp(svg)
    .resize(MASKABLE - inset * 2, MASKABLE - inset * 2)
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: MASKABLE,
      height: MASKABLE,
      channels: 4,
      background: "#0f766e",
    },
  })
    .composite([{ input: artwork, top: inset, left: inset }])
    .png()
    .toFile(path.join(PUBLIC, "icon-maskable-512.png"));
  console.log("wrote icon-maskable-512.png");

  // Browser tab icon. Next serves src/app/icon.png as the favicon.
  await sharp(svg).resize(512, 512).png().toFile(path.join(APP, "icon.png"));
  console.log("wrote src/app/icon.png");

  // Apple touch icon must be opaque and square.
  await sharp(svg)
    .resize(180, 180)
    .flatten({ background: "#0f766e" })
    .png()
    .toFile(path.join(APP, "apple-icon.png"));
  console.log("wrote src/app/apple-icon.png");
}

main().catch((error) => {
  console.error("Icon generation failed:", error);
  process.exit(1);
});
