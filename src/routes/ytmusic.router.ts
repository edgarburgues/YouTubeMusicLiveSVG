import { Router } from "express";
import { timingSafeEqual, createHash } from "node:crypto";
import { historyHandlers } from "../controllers/ytmusic.controller.js";
import type { YTMusic } from "../ytmusic/ytmusic.js";
import { generateSvgContent, generateSvgContentVertical, generateRotatingVinylSvg, setAggressiveNoCacheHeaders } from "../utils/svg_templates.js";

export function ytmusicRouter(client: YTMusic, token = process.env.HISTORY_TOKEN, loadImage?: Parameters<typeof historyHandlers>[1]) {
  const handlers = historyHandlers(client, loadImage);
  const router = Router();
  router.use((_req, res, next) => { setAggressiveNoCacheHeaders(res); next(); });
  if (token) {
    const digest = (value: string) => createHash("sha256").update(value).digest();
    const expected = digest("Bearer " + token);
    router.use("/history", (req, res, next) => {
      if (timingSafeEqual(expected, digest(req.get("authorization") ?? ""))) return next();
      res.set("WWW-Authenticate", "Bearer").status(401).json({ error: "Unauthorized" });
    });
  }
  router.get("/history", handlers.history);
  router.get("/history/first", handlers.first);
  router.get("/svg", handlers.svg(generateSvgContent));
  router.get("/svg-vertical", handlers.svg(generateSvgContentVertical));
  router.get("/svg-vinyl", handlers.svg(generateRotatingVinylSvg));
  return router;
}
