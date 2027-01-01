import { chromium, webkit } from "playwright"; import fs from "node:fs";
for (const e of [chromium, webkit]) { const b = await e.launch(); const p = await b.newPage();
  await p.route("**/*", (r) => r.request().url().endsWith(".avif") ? r.fulfill({ body: fs.readFileSync("public/design-presets/people/gift-man-1.avif"), headers: { "content-type": "application/octet-stream", "x-content-type-options": "nosniff" } }) : r.fulfill({ contentType: "text/html", body: '<picture><source type="image/avif" srcset="/a.avif"><img src="/b.webp"></picture>' }));
  await p.goto("https://m.invalid/"); await p.waitForTimeout(800); console.log("MIME", e.name(), await p.evaluate(() => [document.images[0].naturalWidth, document.images[0].currentSrc])); await b.close(); }
