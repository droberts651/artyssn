import sharp from "sharp";
import { existsSync, writeFileSync } from "fs";

const src = "./public/images/logo.png";
const OUTPUT = "./public/og-image.png";
const CANVAS_W = 1200;
const CANVAS_H = 630;
const LOGO_SIZE = 560; // square badge, centered — ~35px vertical margin, generous horizontal margin

// Same background used for the PWA/home-screen icons in gen-icons.mjs, kept
// in sync so every "logo on a solid background" asset in public/ matches.
const BG_COLOR = { r: 65, g: 91, b: 110, alpha: 1 }; // #415b6e

if (!existsSync(src)) {
  console.error("Error: public/images/logo.png not found.");
  process.exit(1);
}

// Replaces pixels close to `from` color with `to` color (within tolerance per
// channel). Copied from gen-icons.mjs — the logo's own corners are baked in to
// match the navbar's background as camouflage, so pasting it onto a different
// background without this swap leaves a visible seam at the badge's edge.
const replaceColor = async (inputBuffer, from, to, tolerance = 20) => {
  const { data, info } = await sharp(inputBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const buf = Buffer.from(data);
  const channels = info.channels;

  for (let i = 0; i < buf.length; i += channels) {
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    if (
      Math.abs(r - from.r) <= tolerance &&
      Math.abs(g - from.g) <= tolerance &&
      Math.abs(b - from.b) <= tolerance
    ) {
      buf[i] = to.r;
      buf[i + 1] = to.g;
      buf[i + 2] = to.b;
    }
  }

  return sharp(buf, { raw: { width: info.width, height: info.height, channels } }).png().toBuffer();
};

let logo = await sharp(src).resize(LOGO_SIZE, LOGO_SIZE).png().toBuffer();
logo = await replaceColor(logo, { r: 44, g: 62, b: 76 }, BG_COLOR, 20);

const canvas = await sharp({
  create: { width: CANVAS_W, height: CANVAS_H, channels: 3, background: BG_COLOR },
}).png().toBuffer();

const output = await sharp(canvas)
  .composite([{
    input: logo,
    left: Math.round((CANVAS_W - LOGO_SIZE) / 2),
    top: Math.round((CANVAS_H - LOGO_SIZE) / 2),
  }])
  .png()
  .toBuffer();

writeFileSync(OUTPUT, output);
console.log(`Generated ${OUTPUT} (${CANVAS_W}x${CANVAS_H})`);
