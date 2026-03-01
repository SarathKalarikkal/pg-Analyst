import express from "express";
import type { PGAnalystEngine } from "../engine.js";

export function createApiServer(engine: PGAnalystEngine) {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    next();
  });
  app.options("*", (_req, res) => {
    res.sendStatus(204);
  });
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/config", (_req, res) => {
    res.json(engine.getRuntimeConfig());
  });

  app.post("/init", async (_req, res) => {
    try {
      const result = await engine.init();
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  app.post("/ask", async (req, res) => {
    try {
      const question = String(req.body?.question ?? "").trim();
      if (!question) {
        res.status(400).json({ error: "question is required" });
        return;
      }

      const result = await engine.ask(question);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  });

  return app;
}
