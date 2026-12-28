import type { Router } from "express";
import { JUDGE_PAUSE_MESSAGE } from "../shared/judge-policy.ts";

/** No execution, external requests, storage updates, or client-controlled verdicts. */
export function registerPausedJudgeRoutes(router: Router) {
  for (const path of ["/execute", "/submissions"]) {
    router.post(path, (_req, res) => {
      res.status(503).json({ error: JUDGE_PAUSE_MESSAGE, message: JUDGE_PAUSE_MESSAGE, code: "JUDGE_PAUSED" });
    });
  }
}
