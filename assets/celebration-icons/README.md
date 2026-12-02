# Celebration icons

The owner's 3D icons (made with Gemini, 2026-11-11), one per reward moment.

- `originals/` — the images as generated (grey background).
- `layers/` — cut out, 512×512 WebP, one file per moving part. All layers of an
  icon share the same canvas, so they stack exactly (`<name>-base.webp` plus parts
  such as `-badge`, `-tick`, `-rocket`, `-gem`, `-star`; the popper is `-cone` +
  `-confetti`, the broken bolt is `-top` + `-bottom`).

Made with `scripts/celebration-icons/` (run outside the app, in a folder with
`@imgly/background-removal-node` and `sharp` installed):
1. `cut.mjs <originals dir> <cut dir>` removes the background (files named 1–11.jpg).
2. `fix.mjs` repairs cutouts where the remover dropped part of the object
   (used for the broken bolt and the popper).
3. `parts.mjs <cut dir> <layers dir>` splits the moving parts and fills the gap
   they leave (rocket corner, clipboard tick).

The micro-animations live in the celebration playground for now
(https://claude.ai/artifact/9fAG17JCyCZ1pbkVHkeKmk, `RECIPES` in its page).
