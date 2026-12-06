import express from "express";
import { fileURLToPath } from "node:url";
import { ytmusicRouter } from "./src/routes/ytmusic.router.js";
import { YTMusic } from "./src/ytmusic/ytmusic.js";
import { errorHandler } from "./src/middlewares/error.middleware.js";
import { logger } from "./src/utils/logger.js";

export function createApp(...options: Parameters<typeof ytmusicRouter>) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/cards.html", (_req, res) => {
    res.sendFile(fileURLToPath(new URL("./docs/cards.html", import.meta.url)));
  });
  app.use("/api", ytmusicRouter(...options));
  app.use((_req, res) => { res.status(404).json({ error: "Endpoint no encontrado" }); });
  app.use(errorHandler);
  return app;
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 3000);
  createApp(new YTMusic()).listen(port, () => logger.info(`Servidor escuchando en el puerto ${port}`));
}
