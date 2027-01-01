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
// libvips can decode the first APNG frame without reporting the animation.
if (ext === "png") {
    for (
        let offset = 8;
        offset + 12 <= data.length;
        offset += 12 + data.readUInt32BE(offset)
    ) {
        const chunk = data.toString("ascii", offset + 4, offset + 8);
        if (chunk === "acTL") throw Error("Animated PNG is unsupported");
        if (chunk === "IDAT") break;
    }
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
    out.push({
        file: w,
        source_width: max,
        source_height: orientation >= 5 ? width : height,
        width: info.width,
        height: info.height,
    });
    if (w >= max) break;
}
console.log(JSON.stringify(out));
