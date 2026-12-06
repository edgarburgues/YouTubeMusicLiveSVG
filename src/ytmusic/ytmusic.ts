import { createHash } from "node:crypto";
import { readRemote, type RequestFn } from "../utils/http.js";

const origin = "https://music.youtube.com";
export type Track = { thumbnail: string; song: string; author: string };

type Thumbnail = { url?: string; width?: number; height?: number };
type Item = { musicResponsiveListItemRenderer?: {
  thumbnail?: { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Thumbnail[] } } };
  flexColumns?: { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: { text?: string }[] } } }[];
} };
type HistoryPage = { contents?: { singleColumnBrowseResultsRenderer?: { tabs?: {
  tabRenderer?: { content?: { sectionListRenderer?: { contents?: {
    musicShelfRenderer?: { contents?: Item[] }
  }[] } } }
}[] } } };

function parseHistory(data: HistoryPage): Track[] {
  const sections = data?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents;
  if (!Array.isArray(sections)) throw new Error("Unexpected YouTube Music history structure");
  const tracks: Track[] = [];
  for (const section of sections) {
    for (const item of section?.musicShelfRenderer?.contents ?? []) {
      const renderer = item?.musicResponsiveListItemRenderer;
      const thumbs = renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
      let best: Thumbnail | undefined;
      for (const thumb of thumbs) {
        if (typeof thumb?.url !== "string" || !thumb.url) continue;
        if (!best || (thumb.width ?? 0) * (thumb.height ?? 0) > (best.width ?? 0) * (best.height ?? 0)) best = thumb;
      }
      const [title, artist] = renderer?.flexColumns ?? [];
      const song = title?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
      const author = artist?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
      if (typeof song === "string" && song && typeof author === "string" && author && best?.url) {
        tracks.push({ thumbnail: best.url, song, author });
      }
    }
  }
  return tracks;
}

export class YTMusic {
  private headers: Record<string, string>;
  private sapisid: string;
  private visitor = "";
  private version = "";
  private cached?: { tracks: Track[]; until: number };
  private pending?: Promise<Track[]>;

  constructor(raw = process.env.BROWSER_JSON, private request: RequestFn = fetch) {
    if (!raw) throw new Error("BROWSER_JSON is required");
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid JSON in BROWSER_JSON"); }
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed ?? {})) {
      if (typeof value === "string") headers[key.toLowerCase()] = value;
    }
    const cookie = headers.cookie ?? "";
    this.sapisid = cookie.split(";").map(part => part.trim()).find(part => part.startsWith("__Secure-3PAPISID="))?.slice("__Secure-3PAPISID=".length) ?? "";
    if (!this.sapisid) throw new Error("Missing __Secure-3PAPISID in BROWSER_JSON");
    this.headers = { cookie, origin, "user-agent": headers["user-agent"] || "Mozilla/5.0", "content-type": "application/json" };
    if (headers["x-goog-authuser"]) this.headers["x-goog-authuser"] = headers["x-goog-authuser"];
  }

  getHistory(): Promise<Track[]> {
    if (this.cached && this.cached.until > Date.now()) return Promise.resolve(this.cached.tracks);
    return this.pending ??= this.loadHistory().then(tracks => {
      this.cached = { tracks, until: Date.now() + 15_000 };
      return tracks;
    }).finally(() => { this.pending = undefined; });
  }

  private async loadHistory() {
    if (!this.visitor) {
      const page = await readRemote(origin, { headers: { cookie: this.headers.cookie, "user-agent": this.headers["user-agent"] } }, 8_000_000, this.request);
      for (const match of page.toString().matchAll(/ytcfg\.set\s*\(\s*({[\s\S]*?})\s*\)\s*;/g)) {
        try {
          const config = JSON.parse(match[1]);
          if (typeof config.VISITOR_DATA === "string") this.visitor = config.VISITOR_DATA;
          if (typeof config.INNERTUBE_CLIENT_VERSION === "string") this.version = config.INNERTUBE_CLIENT_VERSION;
        } catch { /* Other inline configuration blocks can contain JavaScript. */ }
      }
    }
    const seconds = Math.floor(Date.now() / 1000);
    const digest = createHash("sha1").update(`${seconds} ${this.sapisid} ${origin}`).digest("hex");
    const clientVersion = this.version || `1.${new Date().toISOString().slice(0, 10).replaceAll("-", "")}.01.00`;
    const result = await readRemote(origin + "/youtubei/v1/browse?alt=json", {
      method: "POST",
      headers: { ...this.headers, authorization: `SAPISIDHASH ${seconds}_${digest}`, "x-goog-visitor-id": this.visitor },
      body: JSON.stringify({ context: { client: { clientName: "WEB_REMIX", clientVersion } }, browseId: "FEmusic_history" })
    }, 8_000_000, this.request);
    return parseHistory(JSON.parse(result.toString()));
  }
}
