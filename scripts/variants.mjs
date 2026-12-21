import sharp from "sharp";
import fs from "node:fs";
import { Resvg } from "@resvg/resvg-js";
const [src, ext] = process.argv.slice(2);
let data = fs.readFileSync(src);
if (ext === "svg") {
    if (/<!|href|url\s*\(|<script|<image|<foreignObject/i.test(data.toString()))
        throw Error("External resources forbidden");
    const svg = new Resvg(data, { font: { loadSystemFonts: false } });
    if (svg.width * svg.height > 4000000) throw Error("SVG too large");
    data = svg.render().asPng();
}
const image = sharp(data, { limitInputPixels: 40000000, failOn: "error" });
const { format, pages, width, height, orientation } = await image.metadata();
if (
    pages > 1 ||
    !{
        jpeg: ["jpg", "jpeg"],
        png: ["png", "svg"],
        webp: ["webp"],
        heif: ["avif"],
    }[format]?.includes(ext)
)
    throw Error("Invalid image");
const max = orientation >= 5 ? height : width;
const out = [];
for (const w of [320, 640, 960, 1440, 1920]) {
    const info = await image
        .clone()
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: 86 })
        .toFile(src + "." + w);
    out.push({ file: w, width: info.width, height: info.height });
    if (w >= max) break;
}
console.log(JSON.stringify(out));
