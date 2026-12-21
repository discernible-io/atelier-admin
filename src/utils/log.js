const LEVELS = { error: 0, warn: 1, info: 2, debug: 3, trace: 4 };

const configured = String(
  (import.meta.env && import.meta.env.REACT_APP_LOG_LEVEL) || "info"
).toLowerCase();
const threshold = LEVELS[configured] ?? LEVELS.info;

function emit(level, message, context) {
  if ((LEVELS[level] ?? LEVELS.info) > threshold) return;
  const payload = context && Object.keys(context).length ? context : undefined;
  const fn = console[level] || console.log;
  if (payload) fn(message, payload);
  else fn(message);
}

/** Allowed fallback taken (must be observable per allowed-fallback-standard). */
export function logFallback(message, context = {}) {
  emit("warn", message, { component: "ADMIN", ...context, fallback: true });
}

export function logWarn(message, context = {}) {
  emit("warn", message, { component: "ADMIN", ...context });
}

export function logError(message, context = {}) {
  emit("error", message, { component: "ADMIN", ...context });
}
