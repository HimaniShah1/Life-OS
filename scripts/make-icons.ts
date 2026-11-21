// npx tsx scripts/make-icons.ts : writes the PWA icons to public/icons.
import sharp from "sharp";

const svg = (size: number) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0F0F0F"/>
  <text x="256" y="338" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="260" fill="#F9F5EF">L</text>
  <circle cx="372" cy="150" r="18" fill="#F9F5EF"/>
</svg>`;

for (const [file, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]] as const) {
  await sharp(Buffer.from(svg(size))).png().toFile(`public/icons/${file}`);
}
console.log("icons written");
