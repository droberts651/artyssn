import { chromium } from "playwright";
const SCRATCH = "C:/Users/Drob/AppData/Local/Temp/claude/c--Users-Drob-Desktop-Artyssn/8f8932eb-7505-4a0a-8cd8-88f0be05b4e5/scratchpad";
const BASE = "http://localhost:8080";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE ERROR:", m.text()); });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));

await page.goto(BASE + "/auth");
await page.waitForLoadState("networkidle");
await page.getByRole("textbox", { name: "Email Address" }).fill("qa-test-artist@artyssn.internal");
await page.getByRole("textbox", { name: "Password" }).fill("oyo30vlZ33tgWtzOgTjPmDNv");
await page.getByRole("button", { name: "Sign In" }).click();
await page.waitForURL((url) => !url.pathname.includes("/auth"), { timeout: 15000 });
await page.waitForLoadState("networkidle");

await page.goto(BASE + "/artist/stories");
await page.waitForLoadState("networkidle");
await page.getByRole("button", { name: "New Story" }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "+ Image" }).click();
await page.waitForTimeout(300);

const fs = await import("fs");
const pngBuffer = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
const tmpImgPath = `${SCRATCH}/tiny.png`;
fs.writeFileSync(tmpImgPath, pngBuffer);
const fileInput = page.locator('input[type="file"][accept*="image"]').last();
await fileInput.setInputFiles(tmpImgPath);

// Wait for the actual <img> to appear in the block editor (upload complete)
await page.waitForSelector('img[alt="block"]', { timeout: 20000 }).catch((e) => console.log("img[alt=block] wait failed:", e.message));
await page.waitForTimeout(500);
await page.screenshot({ path: `${SCRATCH}/image_block_state.png` });

const layoutBtnsVisible = await page.locator('button:has-text("Image left")').count();
console.log("Image left buttons found:", layoutBtnsVisible);
