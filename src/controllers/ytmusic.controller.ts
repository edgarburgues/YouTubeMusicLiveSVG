import type { Request, Response } from "express";
import type { YTMusic } from "../ytmusic/ytmusic.js";
import { getImageAndPalette } from "../utils/utils.js";
import type { generateSvgContent } from "../utils/svg_templates.js";

export function historyHandlers(client: YTMusic, loadImage = getImageAndPalette) {
  let cover: { url: string; until: number; image: ReturnType<typeof loadImage> } | undefined;

  const first = async (res: Response) => {
    const [track] = await client.getHistory();
    if (!track) res.status(404).json({ error: "No video found in history" });
    return track;
  };

  return {
    history: async (_req: Request, res: Response) => { res.json(await client.getHistory()); },
    first: async (_req: Request, res: Response) => {
      const track = await first(res);
      if (track) res.json(track);
    },
    svg: (render: typeof generateSvgContent) => async (_req: Request, res: Response) => {
      const track = await first(res);
      if (!track) return;
      if (!cover || cover.url !== track.thumbnail || cover.until <= Date.now()) {
        cover = { url: track.thumbnail, until: Date.now() + 60_000, image: loadImage(track.thumbnail) };
      }
      const { imgBase64Url, dominantColor1Hex, dominantColor2Hex } = await cover.image;
      res.type("image/svg+xml").send(render(track.song, track.author, imgBase64Url, dominantColor1Hex, dominantColor2Hex));
    }
  };
}
