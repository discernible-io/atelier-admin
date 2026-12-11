import { API_BASE } from "../config/env";
import { logFallback } from "../utils/log";

const BASIC_KEY = "atelier-admin-basic";
const ACTOR_KEY = "atelier-admin-actor";

export function getBasicAuth() {
  try {
    return localStorage.getItem(BASIC_KEY) || "";
  } catch {
    return "";
  }
}

export function getActorLabel() {
  try {
    return localStorage.getItem(ACTOR_KEY) || "";
  } catch {
    return "";
  }
}

export function setSession({ basicAuth, actor }) {
  try {
    if (basicAuth) localStorage.setItem(BASIC_KEY, basicAuth);
    else localStorage.removeItem(BASIC_KEY);
    const label = String(actor || "").trim();
    if (label) localStorage.setItem(ACTOR_KEY, label);
    else localStorage.removeItem(ACTOR_KEY);
  } catch {
    // ignore quota / private mode
  }
}

export function clearTokens() {
  setSession({ basicAuth: "", actor: "" });
}

/** Encode SPA admin user/password as HTTP Basic (nginx auth_basic). */
export function encodeBasicAuth(username, password) {
  const user = String(username || "").trim();
  const pass = String(password || "");
  const raw = `${user}:${pass}`;
  if (typeof btoa === "function") {
    return `Basic ${btoa(raw)}`;
  }
  // Node / test fallback
  return `Basic ${Buffer.from(raw, "utf8").toString("base64")}`;
}

function parseErrorEnvelope(data, statusFallback) {
  const nested = data?.error && typeof data.error === "object" ? data.error : null;
  let message = statusFallback;
  let code;
  let requestId;
  let details;

  if (nested) {
    const rawMessage = nested.message ?? statusFallback;
    message = Array.isArray(rawMessage) ? rawMessage.join(", ") : rawMessage;
    code = nested.code;
    requestId = data.requestId ?? data.request_id;
    details = nested.details;
    if (data.requestId == null && data.request_id != null) {
      logFallback("Error envelope used snake_case request_id", {
        operation: "api.parseError",
        used: "request_id",
        skipped: "requestId",
      });
    }
    return { message, code, requestId, details };
  }

  const rawMessage =
    (typeof data.message === "string" ? data.message : null) ??
    (typeof data.error === "string" ? data.error : null) ??
    statusFallback;
  message = Array.isArray(rawMessage) ? rawMessage.join(", ") : rawMessage;
  code = data.code;
  requestId = data.requestId ?? data.request_id;
  details = data.details;

  logFallback("API error used legacy flat envelope", {
    operation: "api.parseError",
    used: "flat",
    skipped: "error.code/error.message",
    status: statusFallback,
  });

  return { message, code, requestId, details };
}

async function request(path, options = {}) {
  const headers = {
    Accept: "application/json",
    ...options.headers,
  };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const auth = options.basicAuth ?? getBasicAuth();
  if (auth) headers.Authorization = auth;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `API ${res.status}`;
    let code;
    let requestId;
    let details;
    const text = await res.text().catch(() => "");
    if (text) {
      try {
        const data = JSON.parse(text);
        ({ message, code, requestId, details } = parseErrorEnvelope(data, message));
      } catch {
        // nginx auth_basic often returns plain text / empty HTML
        if (res.status === 401) message = "Invalid username or password";
        else message = text.slice(0, 200) || message;
      }
    } else if (res.status === 401) {
      message = "Invalid username or password";
    }
    const err = new Error(message);
    err.status = res.status;
    if (code) err.code = code;
    if (requestId) err.requestId = requestId;
    if (details != null) err.details = details;
    if (res.status === 401) clearTokens();
    throw err;
  }

  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    // Plain-text endpoints (e.g. GET /v1/pieces/{id}/diff) return non-JSON bodies.
    return text;
  }
}

// Empty API_BASE means same-origin /v1 (nginx injects atelier Bearer; Vite proxies in DEV).
// Do not treat "" as disabled — production SPA relies on that.
if (!API_BASE) {
  logFallback("API using same-origin /v1 (empty API_BASE)", {
    operation: "api.enabled",
    used: "same-origin /v1",
    skipped: "REACT_APP_API_BASE",
    mode: import.meta.env.MODE,
  });
}

export const api = {
  enabled: true,
  get: (path, opts) => request(path, { ...opts, method: "GET" }),
  post: (path, body, opts) =>
    request(path, { ...opts, method: "POST", body: JSON.stringify(body) }),
  patch: (path, body, opts) =>
    request(path, { ...opts, method: "PATCH", body: JSON.stringify(body) }),
};
