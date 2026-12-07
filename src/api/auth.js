import {
  api,
  clearTokens,
  encodeBasicAuth,
  getActorLabel,
  getBasicAuth,
  setSession,
} from "./client";

/**
 * SPA admin login (username/password → nginx auth_basic).
 * Atelier API key stays on the host and is injected by nginx — never entered here.
 */
export async function loginWithPassword({ username, password }) {
  if (!api.enabled) throw new Error("API not configured (REACT_APP_API_BASE)");
  const user = String(username || "").trim();
  const pass = String(password || "");
  if (!user || !pass) throw new Error("Username and password required");

  const basicAuth = encodeBasicAuth(user, pass);
  const tip = await api.get("/v1/tip", { basicAuth });
  setSession({ basicAuth, actor: user });
  return {
    actor: user,
    tip: tip?.sha || "",
  };
}

export async function logout() {
  clearTokens();
}

/** Session probe — Basic to nginx; nginx injects atelier Bearer upstream. */
export async function fetchSession() {
  if (!api.enabled) throw new Error("API not configured");
  if (!getBasicAuth()) throw new Error("No session");
  const tip = await api.get("/v1/tip");
  return {
    actor: getActorLabel() || "session",
    tip: tip?.sha || "",
  };
}
