import type { ErrorRequestHandler } from "express";
import { logger } from "../utils/logger.js";

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  logger.error(error instanceof Error ? error.name : "Request failed");
  res.status(500).json({ error: "Internal Server Error" });
};
