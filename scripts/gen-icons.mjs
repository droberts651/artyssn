import sharp from "sharp";
import toIco from "to-ico";
import { existsSync, readFileSync, writeFileSync } from "fs";

const src = "./public/images/logo.png";
const BG_COLOR = { r: 65, g: 91, b: 110, alpha: 1 }; // #415b6e

if (!existsSync(src)) {
  console.error("Error: public/images/logo.png not found.");
  process.exit(1);
}

// Creates a circular SVG mask at the given size
const circleMask = (size) => Buffer.from(
  `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="white"/>
  </svg>`
);

// Circular logo with transparent background (for favicons / CSS-clipped uses)
const resizeCircular = (size) =>
  sharp(src)
    .resize(size, size)
    .composite([{ input: circleMask(size), blend: "dest-in" }])
    .png()
    .toBuffer();

// Replaces pixels close to `from` color with `to` color (within tolerance per channel).
// Used to swap the logo's navbar-colored corners to match the icon background.
const replaceColor = async (inputBuffer, from, to, tolerance = 20) => {
  const { data, info } = await sharp(inputBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buf = Buffer.from(data);
  const channels = info.channels; // 4 (RGBA)

  for (let i = 0; i < buf.length; i += channels) {
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    if (
      Math.abs(r - from.r) <= tolerance &&
      Math.abs(g - from.g) <= tolerance &&
      Math.abs(b - from.b) <= tolerance
    ) {
      buf[i]     = to.r;
      buf[i + 1] = to.g;
      buf[i + 2] = to.b;
      // alpha unchanged
    }
  }

  return sharp(buf, { raw: { width: info.width, height: info.height, channels } })
    .png()
    .toBuffer();
};

// Solid-background version for PWA/home-screen icons.
// Full unmasked logo with corner color replaced to blend with BG_COLOR.
const resizeOnBackground = async (size) => {
  const padding = Math.round(size * 0.08);
  const logoSize = size - padding * 2;

  let logo = await sharp(src)
    .resize(logoSize, logoSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  // Replace #2C3E4C (navbar color used as camouflage in logo corners) with BG_COLOR
  logo = await replaceColor(logo, { r: 44, g: 62, b: 76 }, BG_COLOR, 20);

  const bg = await sharp({
    create: { width: size, height: size, channels: 4, background: BG_COLOR },
  }).png().toBuffer();

  return sharp(bg)
    .composite([{ input: logo, blend: "over", left: padding, top: padding }])
    .png()
    .toBuffer();
};

// PWA / home-screen icons — solid background so corners aren't white on iOS
const pwaOutputs = [
  { file: "./public/icon-512.png",         size: 512 },
  { file: "./public/icon-192.png",         size: 192 },
  { file: "./public/apple-touch-icon.png", size: 180 },
];

// Favicon — keep transparent (browser tabs, CSS clips)
const faviconOutput = { file: "./public/favicon-32.png", size: 32 };

// Generate PWA icons (with background)
await Promise.all(
  pwaOutputs.map(async ({ file, size }) => {
    const buf = await resizeOnBackground(size);
    writeFileSync(file, buf);
    console.log(`Generated ${file}`);
  })
);

// Generate favicon-32 (transparent)
const favicon32 = await resizeCircular(faviconOutput.size);
writeFileSync(faviconOutput.file, favicon32);
console.log(`Generated ${faviconOutput.file}`);

// Generate favicon.ico (multi-size: 16, 32, 48)
const icoSizes = [16, 32, 48];
const icoBuffers = await Promise.all(icoSizes.map((s) => resizeCircular(s)));
const icoBuffer = await toIco(icoBuffers);
writeFileSync("./public/favicon.ico", icoBuffer);
console.log("Generated ./public/favicon.ico");

// Generate favicon.svg (SVG wrapping the logo as base64 with circular clip)
const logoBase64 = readFileSync(src).toString("base64");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 64 64">
  <defs>
    <clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath>
  </defs>
  <image href="data:image/png;base64,${logoBase64}" width="64" height="64" clip-path="url(#c)"/>
</svg>`;
writeFileSync("./public/favicon.svg", svg);
console.log("Generated ./public/favicon.svg");

console.log("Done.");
