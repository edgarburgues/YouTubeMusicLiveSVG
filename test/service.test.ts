import { test, expect, spyOn } from "bun:test";
import { once } from "node:events";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createApp } from "../index";
import { YTMusic } from "../src/ytmusic/ytmusic";
import { getImageAndPalette } from "../src/utils/utils";
import { readRemote } from "../src/utils/http";

const credentials = JSON.stringify({ Cookie: "a=b;__Secure-3PAPISID=fake=" });
const thumb = "https://i.ytimg.com/cover.png";
function shelf(song: string) {
  return { musicShelfRenderer: { contents: [{ musicResponsiveListItemRenderer: {
    thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: thumb, width: 80, height: 80 }] } } },
    flexColumns: [song, "Artist"].map(text => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } }))
  } }] } };
}
function page(items: unknown[]) {
  return Response.json({ contents: { singleColumnBrowseResultsRenderer: { tabs: [
    { tabRenderer: { content: { sectionListRenderer: { contents: items } } } }
  ] } } });
}
const bootstrap = () => new Response('ytcfg.set({"VISITOR_DATA":"v","INNERTUBE_CLIENT_VERSION":"1.test"});');

test("fresh signatures, cookie parsing, retry and all shelves", async () => {
  const calls: string[] = [];
  let retry = true;
  const client = new YTMusic(credentials, async (_url, init) => {
    if (!init?.method) return bootstrap();
    expect(JSON.parse(String(init.body)).context.client.clientVersion).toBe("1.test");
    calls.push(new Headers(init.headers).get("authorization")!);
    if (retry) { retry = false; return new Response(null, { status: 503 }); }
    return page([{}, shelf("One"), shelf("Two")]);
  });
  const clock = spyOn(Date, "now").mockReturnValue(100_000);
  try {
    await expect(client.getHistory()).rejects.toThrow("503");
    const result = await Promise.all([client.getHistory(), client.getHistory()]);
    expect(result[0].map(t => t.song)).toEqual(["One", "Two"]);
    expect(calls.length).toBe(2);
    clock.mockReturnValue(200_000);
    await client.getHistory();
    const hash = createHash("sha1").update("200 fake= https://music.youtube.com").digest("hex");
    expect(calls[2]).toBe("SAPISIDHASH 200_" + hash);
  } finally { clock.mockRestore(); }
});

test("HTTP routes, private JSON, shared cover, SVG encoding and layout", async () => {
  const png = await sharp({ create: { width: 30, height: 30, channels: 3, background: "#1594ac" } }).png().toBuffer();
  let downloads = 0;
  let queries = 0;
  const client = new YTMusic(credentials, async (_url, init) => {
    if (!init?.method) return bootstrap();
    queries++;
    return page([shelf("Blue & Gold")]);
  });
  const app = createApp(client, "private", url => getImageAndPalette(url, async () => {
    downloads++;
    return new Response(new Uint8Array(png));
  }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing HTTP address");
    const base = `http://127.0.0.1:${address.port}/api/`;
    for (const route of ["history", "history/first"]) expect((await fetch(base + route)).status).toBe(401);
    const auth = { headers: { authorization: "Bearer private" } };
    const history = await (await fetch(base + "history", auth)).json();
    if (!Array.isArray(history)) throw new Error("Expected a JSON history list");
    expect(history[0]).toEqual(await (await fetch(base + "history/first", auth)).json());
    const svgs = await Promise.all(["svg", "svg-vertical", "svg-vinyl"].map(async route => {
      const res = await fetch(base + route);
      expect(res.headers.get("content-type")).toContain("image/svg+xml");
      const svg = await res.text();
      expect(svg).toContain("Blue &amp; Gold");
      expect(svg).toContain("data:image/jpeg;base64,/9j/");
      return svg;
    }));
    expect(svgs[0]).toContain("LAST PLAYED");
    const bars = [...svgs[1].matchAll(/<rect class="bar" x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)];
    expect(bars.length).toBe(5);
    expect(bars.every(([, x, w]) => Number(x) >= 0 && Number(x) + Number(w) <= 200)).toBe(true);
    expect(downloads).toBe(1);
    expect(queries).toBe(1);
  } finally { server.closeAllConnections(); server.close(); }
});

test("bounded response bodies and empty history", async () => {
  await expect(readRemote("https://example.invalid", {}, 4, async () => new Response("12345"))).rejects.toThrow("size limit");
  const client = new YTMusic(credentials, async (_url, init) => init?.method ? page([]) : bootstrap());
  expect(await client.getHistory()).toEqual([]);
});
