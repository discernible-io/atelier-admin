/** Human-facing API error text; includes requestId when the envelope provides it. */
export function formatApiError(err, fallback = "API error") {
  const message = err?.message || fallback;
  if (err?.requestId) return `${message} (requestId: ${err.requestId})`;
  return message;
}
