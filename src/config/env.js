import { logFallback } from "../utils/log";

const DEFAULT_PUBLIC_ORIGIN = "https://admin.atelier.dihola.io";
const DEFAULT_TITLE = "Atelier Admin";

const rawOrigin = import.meta.env.REACT_APP_PUBLIC_ORIGIN;
export const PUBLIC_ORIGIN = rawOrigin ?? DEFAULT_PUBLIC_ORIGIN;
if (rawOrigin == null) {
  logFallback("Using default PUBLIC_ORIGIN", {
    operation: "config.PUBLIC_ORIGIN",
    used: DEFAULT_PUBLIC_ORIGIN,
    reason: "REACT_APP_PUBLIC_ORIGIN unset",
  });
}

const rawApiBase = import.meta.env.REACT_APP_API_BASE;
export const API_BASE = rawApiBase ?? "";
if (rawApiBase == null) {
  logFallback("API_BASE empty (config default)", {
    operation: "config.API_BASE",
    used: "",
    reason: "REACT_APP_API_BASE unset",
  });
}

const rawTitle = import.meta.env.REACT_APP_TITLE;
export const APP_TITLE = rawTitle ?? DEFAULT_TITLE;
if (rawTitle == null) {
  logFallback("Using default APP_TITLE", {
    operation: "config.APP_TITLE",
    used: DEFAULT_TITLE,
    reason: "REACT_APP_TITLE unset",
  });
}

export const DEPLOY_LABEL = import.meta.env.REACT_APP_DEPLOY_LABEL ?? "";
