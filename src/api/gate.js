import { api } from "./client";
import { toQuery } from "../utils/piecesQuery";

/** Newest change-feed page, or resume from `since` (GET /v1/feed). */
export async function getFeed({ since, limit = 50 } = {}) {
  if (!api.enabled) throw new Error("API not configured");
  const params = { limit };
  if (since) params.since = since;
  return api.get(`/v1/feed${toQuery(params)}`);
}

/** Feed projection self-check (GET /v1/feed/health). */
export async function getFeedHealth() {
  if (!api.enabled) throw new Error("API not configured");
  return api.get("/v1/feed/health");
}

/** Current actor watches and push config (GET /v1/feed/watches). */
export async function getFeedWatches() {
  if (!api.enabled) throw new Error("API not configured");
  return api.get("/v1/feed/watches");
}

/** Compare meta/workflow.md to code authority (GET /v1/workflow/drift). */
export async function getWorkflowDrift() {
  if (!api.enabled) throw new Error("API not configured");
  return api.get("/v1/workflow/drift");
}

/** Structured skill release deltas (GET /v1/skill/changelog). */
export async function getSkillChangelog() {
  if (!api.enabled) throw new Error("API not configured");
  return api.get("/v1/skill/changelog");
}
