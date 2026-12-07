import { api, clearTokens, setAccessToken } from "./client";

/** Validate an atelier Bearer API key via GET /v1/tip. */
export async function loginWithApiKey(apiKey) {
  if (!api.enabled) throw new Error("API not configured (REACT_APP_API_BASE)");
  const key = String(apiKey || "").trim();
  if (!key) throw new Error("API key required");
  const tip = await api.get("/v1/tip", { accessToken: key });
  setAccessToken(key);
  return {
    actor: "session",
    tip: tip?.sha || "",
  };
}

export async function logout() {
  clearTokens();
}

/** Session probe — atelier has no /v1/me; tip proves the key still works. */
export async function fetchSession() {
  if (!api.enabled) throw new Error("API not configured");
  const tip = await api.get("/v1/tip");
  return {
    actor: "session",
    tip: tip?.sha || "",
  };
}
