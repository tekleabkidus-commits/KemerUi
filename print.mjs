import fs from "node:fs"; import path from "node:path"; import sharp from "sharp";
const all=fs.readdirSync(process.env.DIR,{recursive:true}).filter(f=>/quick-access.*png$/.test(f));
for(const f of all){const b=await sharp(path.join(process.env.DIR,f)).webp({quality:80}).toBuffer();
console.log("PIC "+path.basename(f)+" "+b.length);for(let i=0,s=b.toString("base64");i<s.length;i+=4000)console.log("B64 "+s.slice(i,i+4000));}
