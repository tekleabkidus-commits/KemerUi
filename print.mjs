import fs from "node:fs"; import sharp from "sharp";
for(const f of ["chromium-widget-320","chromium-widget-390","chromium-widget-700","chromium-widget-1248","chromium-popup-320"]){const p="pics/deposit-words-"+f+".png"; if(!fs.existsSync(p))continue;
const m=await sharp(p).metadata(); const H=Math.min(m.height, f.includes("popup")?3200:3400), c=Math.ceil(H/ (f.includes("popup")?1600:1216));
const b=await sharp(p).extract({left:0,top:0,width:m.width,height:H}).webp({quality:70}).toBuffer();
console.log("PIC "+f+" "+b.length);for(let i=0,s=b.toString("base64");i<s.length;i+=4000)console.log("B64 "+s.slice(i,i+4000));}
