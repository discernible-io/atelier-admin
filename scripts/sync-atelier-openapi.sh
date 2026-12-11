#!/bin/sh
# Refresh api-docs/target-swagger.json from discernible-io/atelier (OpenAPI 3).
# Override source with ATELIER_OPENAPI_URL (raw swagger URL or gate /v1/openapi.json).
set -eu

REPO_ROOT="$(CDPATH= cd "$(dirname "$0")/.." && pwd)"
OUT="${REPO_ROOT}/api-docs/target-swagger.json"
DEFAULT_URL="https://raw.githubusercontent.com/discernible-io/atelier/main/api-docs/swagger.json"
URL="${ATELIER_OPENAPI_URL:-$DEFAULT_URL}"
TMP="$(mktemp)"

cleanup() { rm -f "$TMP"; }
trap cleanup EXIT

echo "sync-atelier-openapi: fetching ${URL}"
curl -fsSL "$URL" -o "$TMP"

python3 - "$TMP" <<'PY'
import json, sys
path = sys.argv[1]
with open(path, encoding="utf-8") as f:
    data = json.load(f)
if data.get("openapi") is None or not isinstance(data.get("paths"), dict):
    raise SystemExit("sync-atelier-openapi: not an OpenAPI document with paths")
if "/v1/pieces" not in data["paths"]:
    raise SystemExit("sync-atelier-openapi: missing GET /v1/pieces")
skill = (data.get("info") or {}).get("x-skill") or {}
print(
    "sync-atelier-openapi: ok",
    f"skill={skill.get('version', '?')}",
    f"paths={len(data['paths'])}",
)
PY

mkdir -p "$(dirname "$OUT")"
cp "$TMP" "$OUT"
echo "sync-atelier-openapi: wrote ${OUT}"
