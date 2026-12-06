import { escape } from "html-escaper";
import type { Response } from "express";

export function setAggressiveNoCacheHeaders(res: Response) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Surrogate-Control", "no-store");
  res.setHeader("X-Accel-Expires", "0");
  res.setHeader("X-Timestamp", Date.now().toString());
}

const sans = "'Segoe UI', Arial, sans-serif";
const display = "'Arial Narrow', 'Segoe UI', Arial, sans-serif";
const mono = "'Courier New', monospace";
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function caption(text: string, x: number, baseline: number, width: number, size: number, isTitle: boolean) {
  // Estimate advances in em units so a wide glyph consumes more space than an i.
  // Reserve room for the ellipsis and constrain truncated lines to the available width.
  let used = 0;
  let visible = "";
  let withEllipsis = "";
  let clipped = false;
  for (const { segment } of graphemes.segment(text)) {
    const advance = /[MW@%]|[^\u0000-\u024f]/u.test(segment) ? 1.05
      : /[iljI.,'!\s]/.test(segment) ? 0.32 : /[A-Z]/.test(segment) ? 0.76 : 0.57;
    used += advance * size;
    if (used > width) { clipped = true; break; }
    visible += segment;
    if (used <= width - size) withEllipsis = visible;
  }
  const length = clipped || used > width * 0.94 ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : "";
  return `<text x="${x}" y="${baseline}" font-size="${size}" font-family="${isTitle ? display : sans}" font-weight="${isTitle ? 800 : 450}" letter-spacing="${isTitle ? -1.1 : 0}"${length}>${escape(clipped ? visible.trimEnd() + "…" : visible)}</text>`;
}

function status(x: number, y: number) {
  return `<circle cx="${x+3}" cy="${y-3.5}" r="3" fill="var(--accent)"/><text x="${x+13}" y="${y}" font-family="${mono}" font-size="10" font-weight="bold" letter-spacing="1.4">LAST PLAYED</text>`;
}

function imprint(x: number, y: number) {
  return `<g transform="translate(${x} ${y})"><circle r="6.5" cx="7" cy="-4" fill="none" stroke="currentColor"/><circle r="4.4" cx="7" cy="-4" fill="currentColor"/><path d="M6 -6.4 9.5 -4 6 -1.6Z" fill="var(--paper)"/><text x="18" font-family="${sans}" font-size="11" font-weight="600">YouTube Music</text></g>`;
}

function waveform(x: number, center: number, width: number, count: number, speed: number) {
  const pattern = [0.27, 0.48, 0.37, 0.78, 1, 0.67, 0.35, 0.58, 0.88, 0.63, 0.42, 0.24];
  const bars = Math.max(0, Math.min(64, Math.trunc(count)));
  const step = width / Math.max(bars, 1);
  return Array.from({ length: bars }, (_, i) => {
    const height = 24 * pattern[i % pattern.length];
    return `<rect class="bar" x="${(x + i * step).toFixed(2)}" y="${center - height / 2}" width="${Math.min(4.5, step * 0.58)}" height="${height}" rx="1" style="animation-duration:${Math.max(0.1, speed)}s;animation-delay:-${(i * 0.17).toFixed(2)}s"/>`;
  }).join("");
}

type Variant = "sleeve" | "portrait" | "record";
function render(variant: Variant, title: string, artist: string, cover: string, color1: string, color2: string, bars: number, speed: number) {
  const portrait = variant === "portrait";
  const record = variant === "record";
  const width = portrait ? 200 : 500;
  const height = portrait ? 250 : 200;
  const paper = "#10131a";
  const ink = "#fcfaf6";
  // Mix the second ink with white to keep thin marks visible on dark sleeves.
  const rgb = color2.match(/^#([0-9a-f]{6})$/i)?.[1] ?? "dae1ee";
  const accent = "#" + [0, 2, 4].map(i =>
    Math.round(parseInt(rgb.slice(i, i + 2), 16) * 0.72 + 255 * 0.28).toString(16).padStart(2, "0")
  ).join("");
  const id = "s" + crypto.randomUUID();
  const coverImage = (x: number, y: number, side: number) =>
    `<image x="${x}" y="${y}" width="${side}" height="${side}" href="${escape(cover)}" preserveAspectRatio="xMidYMid slice"/>`;
  let body: string;
  if (portrait) {
    body = `${coverImage(-14, -5, 228)}
      <rect width="200" height="250" fill="url(#${id}-fade)"/>
      <g fill="var(--accent)">${waveform(15, 151, 51, bars, speed)}</g>
      ${status(15, 176)}
      ${caption(title, 14, 209, 171, 29, true)}
      <g fill="#e0e0df">${caption(artist, 16, 231, 167, 14, false)}</g>`;
  } else {
    let artwork: string;
    if (record) {
      const grooves = Array.from({ length: 22 }, (_, i) =>
        `<circle cx="92" cy="98" r="${42 + i * 2.85}" fill="none" stroke="#e0e3e7" stroke-opacity="${i % 5 === 0 ? 0.3 : 0.12}" stroke-width=".8"/>`).join("");
      artwork = `<circle cx="92" cy="102" r="110" fill="#06070a"/>
        <circle cx="92" cy="98" r="105" fill="url(#${id}-disc)" stroke="#75747b" stroke-width="1"/>${grooves}
        <g class="spin" style="transform-origin:92px 98px" clip-path="url(#${id}-label)">${coverImage(54, 60, 76)}</g>
        <circle cx="92" cy="98" r="4" fill="#0a0a0e" stroke="#c5c6c5" stroke-width="1.5"/>
        <path d="M183 13 171 86 151 115" fill="none" stroke="#08090c" stroke-width="7" stroke-linecap="round"/>
        <path d="M182 11 170 84 150 113" fill="none" stroke="#c1c0bc" stroke-width="3" stroke-linecap="round"/>
        <path d="m151 107 -11 14" stroke="#f4ead6" stroke-width="6"/><circle cx="182" cy="11" r="8" fill="#484a4b" stroke="#c8c6c2"/>`;
    } else {
      artwork = `<g transform="rotate(5 99 100)"><rect x="24" y="21" width="157" height="157" rx="3" fill="var(--accent)"/></g>
        <g transform="rotate(-4 99 100)"><rect x="18" y="21" width="160" height="162" fill="#05060a" opacity=".55"/>
        ${coverImage(18, 19, 160)}<rect x="18.5" y="19.5" width="159" height="159" stroke="#fff" stroke-opacity=".28" fill="none"/></g>`;
    }
    const x = record ? 218 : 203;
    body = `<rect width="500" height="200" fill="url(#${id}-tint)"/>
      <rect width="500" height="200" fill="url(#${id}-shade)"/>
      ${artwork}
      ${status(x, 38)}
      ${caption(title, x-2, 101, 479-x, 36, true)}
      <g fill="#dedfea">${caption(artist, x, 127, 479-x, 16, false)}</g>
      ${imprint(x, 174)}
      <g fill="var(--accent)">${waveform(381, 169, 97, bars, speed)}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${id}-title" style="--paper:${paper};--accent:${accent};color:${ink}" fill="${ink}">
    <title id="${id}-title">${escape(title)} — ${escape(artist)} · Last played on YouTube Music</title>
    <defs>
      <clipPath id="${id}-edge"><rect width="${width}" height="${height}" rx="10"/></clipPath>
      ${portrait ? `<linearGradient id="${id}-fade" x2="0" y2="1"><stop offset=".37" stop-color="#0b0c12" stop-opacity="0"/><stop offset=".6" stop-color="#0b0c12" stop-opacity=".85"/><stop offset="1" stop-color="#0b0c12"/></linearGradient>` : `
      <linearGradient id="${id}-tint" x2="1" y2=".75"><stop stop-color="${escape(color1)}"/><stop offset="1" stop-color="${escape(color2)}"/></linearGradient>
      <linearGradient id="${id}-shade" x2="1" y2=".55"><stop stop-color="#0b0c16" stop-opacity=".26"/><stop offset=".52" stop-color="#0b0c16" stop-opacity=".78"/><stop offset="1" stop-color="#0b0c16" stop-opacity=".94"/></linearGradient>`}
      ${record ? `<clipPath id="${id}-label"><circle cx="92" cy="98" r="38"/></clipPath>
      <linearGradient id="${id}-disc" x2=".84" y2=".65"><stop stop-color="#111217"/><stop offset=".28" stop-color="#252730"/><stop offset=".42" stop-color="#64646d"/><stop offset=".53" stop-color="#1a1b22"/><stop offset=".8" stop-color="#0c0d12"/><stop offset="1" stop-color="#393b42"/></linearGradient>` : ""}
    </defs>
    <style>
      @keyframes pulse { from { transform:scaleY(.5) } to { transform:scaleY(1) } }
      @keyframes rotation { to { transform:rotate(360deg) } }
      @media (prefers-reduced-motion:no-preference) {
        .bar { transform-box:fill-box;transform-origin:center;animation:pulse 1s ease-in-out infinite alternate }
        .spin { animation:rotation 10s linear infinite }
      }
    </style>
    <g clip-path="url(#${id}-edge)"><rect width="${width}" height="${height}" fill="${paper}"/>${body}</g>
    <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="9.5" fill="none" stroke="#20201a" stroke-opacity=".17"/>
  </svg>`;
}

export function generateSvgContent(title: string, artist: string, cover: string, first: string, second: string, bars = 12, speed = 0.8) {
  return render("sleeve", title, artist, cover, first, second, bars, speed);
}
export function generateSvgContentVertical(title: string, artist: string, cover: string, first: string, second: string, bars = 5, speed = 1) {
  return render("portrait", title, artist, cover, first, second, bars, speed);
}
export function generateRotatingVinylSvg(title: string, artist: string, cover: string, first: string, second: string, bars = 10, speed = 1) {
  return render("record", title, artist, cover, first, second, bars, speed);
}
