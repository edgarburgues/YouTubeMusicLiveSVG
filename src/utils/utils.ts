import sharp from "sharp";
import { readRemote, type RequestFn } from "./http.js";
import { logger } from "./logger.js";

export async function getImageAndPalette(thumbnail: string, request: RequestFn = fetch) {
  try {
    const url = new URL(thumbnail);
    if (url.protocol !== "https:" || url.port || url.username || url.password ||
        !/(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com|youtube\.com)$/.test(url.hostname)) {
      throw new Error("Unsupported thumbnail origin");
    }
    const bytes = await readRemote(url.href, {}, 4_000_000, request);
    const image = sharp(bytes, { limitInputPixels: 16_000_000 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp", "avif", "heif", "gif"].includes(format)) throw new Error("Unsupported thumbnail format");
    const jpeg = await image.rotate().resize(320, 320, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    const { dominant } = await sharp(jpeg).stats();
    const pixels = await sharp(jpeg).resize(24, 24, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const base = [dominant.r, dominant.g, dominant.b];
    // Choose a recurring contrasting ink, so a single bright pixel cannot tint a whole card.
    const bins = new Map<number, number>();
    for (let i = 0; i < pixels.length; i += 3) {
      const key = ((pixels[i] >> 5) << 6) | ((pixels[i + 1] >> 5) << 3) | (pixels[i + 2] >> 5);
      bins.set(key, (bins.get(key) ?? 0) + 1);
    }
    let accent = base;
    let best = 0;
    for (const [key, count] of bins) {
      if (count < 6) continue;
      const rgb = [key >> 6, (key >> 3) & 7, key & 7].map(n => n * 32 + 16);
      const distance = Math.hypot(...rgb.map((v, i) => v - base[i]));
      const score = Math.sqrt(count) * distance;
      if (score > best) { best = score; accent = rgb; }
    }
    const hex = (rgb: number[]) => "#" + rgb.map(c => c.toString(16).padStart(2, "0")).join("");
    return { imgBase64Url: "data:image/jpeg;base64," + jpeg.toString("base64"), dominantColor1Hex: hex(base), dominantColor2Hex: hex(accent) };
  } catch {
    logger.warn("Thumbnail unavailable");
    const placeholder = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#333"/><text x="60" y="75" text-anchor="middle" fill="white" font-size="46">♪</text></svg>';
    return { imgBase64Url: "data:image/svg+xml;base64," + Buffer.from(placeholder).toString("base64"), dominantColor1Hex: "#303030", dominantColor2Hex: "#181818" };
  }
}
