#!/usr/bin/env bash
# Local mirror of .github/workflows/deploy.yml — build with podman and run the same pod layout.
#
# Usage (from repo root):
#   ./scripts/deploy-local-podman.sh
#   ./scripts/deploy-local-podman.sh --build-only
#   TARGET=main ./scripts/deploy-local-podman.sh
#   ./scripts/deploy-local-podman.sh --skip-ci
#   ./scripts/deploy-local-podman.sh --skip-enforce
#
# Pre-build gates (same order as deploy.yml build-images):
#   1. Secret scan (Gitleaks) — mirrors gitleaks/gitleaks-action@ff98106… # v2
#   2. Enforce minimum package age
#   3. Validate public env files
#
# TARGET defaults from the current git branch (main → main, development → development).
# Override with TARGET=… when needed. Both tiers share host :9743, so a wrong TARGET
# replaces the other tier's pod with a mis-baked SPA.
#
set -euo pipefail
[[ "${TRACE:-0}" == 1 ]] && set -x

REPO_ROOT="${REPO_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
APP_DIR="${APP_DIR:-$HOME/atelier-admin-app}"
APP_DIR="${APP_DIR/#\~/$HOME}"

if [[ -z "${TARGET:-}" ]]; then
  if command -v git >/dev/null 2>&1 && git -C "$REPO_ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    branch="$(git -C "$REPO_ROOT" branch --show-current 2>/dev/null || true)"
    case "$branch" in
      main) TARGET=main ;;
      development) TARGET=development ;;
      *) TARGET=main ;;
    esac
  else
    TARGET=main
  fi
fi

POD_NAME="${POD_NAME:-atelier-admin-pod}"
NGINX_CONTAINER_NAME="${NGINX_CONTAINER_NAME:-atelier-admin-nginx}"
# SPA-only: do not start a Node/API container in this pod — nginx owns TLS + static.
HEALTH_CHECK_TIMEOUT="${HEALTH_CHECK_TIMEOUT:-120}"
HEALTH_CHECK_INTERVAL="${HEALTH_CHECK_INTERVAL:-5}"
USE_LOCAL_RESOLVE="${USE_LOCAL_RESOLVE:-1}"

REGISTRY="localhost"
DOMAIN_MAIN="admin.dihola.io"
DOMAIN_DEVELOPMENT="admin.dihola.io"
PORT_MAIN=9743
PORT_DEVELOPMENT=9743

RUN_BUILD=1
RUN_DEPLOY=1
SKIP_CI=0
SKIP_ENFORCE=0
# Pin matches deploy.yml: gitleaks/gitleaks-action@ff98106e4c7b2bc287b24eaf42907196329070c7 # v2
GITLEAKS_VERSION="${GITLEAKS_VERSION:-8.30.1}"

usage() {
  sed -n '1,24p' "$0"
}

for arg in "$@"; do
  case "$arg" in
    --build-only) RUN_DEPLOY=0 ;;
    --deploy-only|--skip-build) RUN_BUILD=0 ;;
    --skip-ci) SKIP_CI=1 ;;
    --skip-enforce) SKIP_ENFORCE=1 ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg (try --help)" >&2
      exit 1
      ;;
  esac
done

if command -v git >/dev/null 2>&1 && git -C "$REPO_ROOT" rev-parse --short HEAD >/dev/null 2>&1; then
  DEFAULT_SHA="$(git -C "$REPO_ROOT" rev-parse --short HEAD)"
else
  DEFAULT_SHA="local"
fi
DEPLOY_SHA="${DEPLOY_SHA:-$DEFAULT_SHA}"

case "$TARGET" in
  development)
    NGINX_BUILD_ENV="development"
    APP_BUILD_ENV="development"
    DOMAIN="${DOMAIN:-$DOMAIN_DEVELOPMENT}"
    APP_PORT="${APP_PORT:-$PORT_DEVELOPMENT}"
    ;;
  main)
    NGINX_BUILD_ENV="main"
    APP_BUILD_ENV="main"
    DOMAIN="${DOMAIN:-$DOMAIN_MAIN}"
    APP_PORT="${APP_PORT:-$PORT_MAIN}"
    ;;
  *)
    echo "TARGET must be 'development' or 'main' (got: $TARGET)" >&2
    exit 1
    ;;
esac

NGINX_IMAGE_NAME="atelier-admin-nginx"
NGINX_IMAGE="${REGISTRY}/${NGINX_IMAGE_NAME}:${DEPLOY_SHA}"

cd "$REPO_ROOT"

run_gitleaks() {
  echo "==> [build-images] Secret scan (Gitleaks)"
  local config_args=()
  if [[ -f "${REPO_ROOT}/.gitleaks.toml" ]]; then
    config_args=(--config "${REPO_ROOT}/.gitleaks.toml")
  fi

  if command -v gitleaks >/dev/null 2>&1; then
    gitleaks detect --source "$REPO_ROOT" --no-banner --redact "${config_args[@]}"
    return
  fi

  local tmpdir gitleaks_bin
  tmpdir="$(mktemp -d)"
  gitleaks_bin="${tmpdir}/gitleaks"
  echo "gitleaks not on PATH; downloading v${GITLEAKS_VERSION}…"
  if curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" \
      | tar -xz -C "$tmpdir" gitleaks; then
    "$gitleaks_bin" detect --source "$REPO_ROOT" --no-banner --redact "${config_args[@]}"
    rm -rf "$tmpdir"
  else
    rm -rf "$tmpdir"
    echo "Failed to download gitleaks ${GITLEAKS_VERSION} (install gitleaks or pass --skip-ci)" >&2
    exit 1
  fi
}

enforce_minimum_package_age() {
  echo "==> [build-images] Enforce minimum package age"
  if ! command -v node >/dev/null 2>&1; then
    echo "node is required for package-age enforcement" >&2
    exit 1
  fi
  node "${REPO_ROOT}/scripts/enforce-minimum-package-age.js"
}

validate_public_env_files() {
  echo "==> [build-images] Validate public env files"
  if ! command -v node >/dev/null 2>&1; then
    echo "node is required for env validation" >&2
    exit 1
  fi
  node "${REPO_ROOT}/scripts/validate-env-files.mjs"
}

run_build_gates() {
  if [[ "$SKIP_CI" -eq 0 ]]; then
    run_gitleaks
  else
    echo "==> Skipping Gitleaks (--skip-ci)"
  fi

  if [[ "$SKIP_ENFORCE" -eq 0 ]]; then
    enforce_minimum_package_age
  else
    echo "==> Skipping package-age enforcement (--skip-enforce)"
  fi

  validate_public_env_files
}

build_images() {
  echo "==> [build-images] Build Nginx image (SPA baked in)"
  local -a tags=(-t "${NGINX_IMAGE}")
  if [[ "$TARGET" == "main" ]]; then
    tags+=(-t "${REGISTRY}/${NGINX_IMAGE_NAME}:latest")
  fi
  podman build -f nginx.Dockerfile \
    --build-arg "APP_BUILD_ENV=${APP_BUILD_ENV}" \
    --build-arg "NODE_ENV=${NGINX_BUILD_ENV}" \
    "${tags[@]}" \
    "${REPO_ROOT}"
}

setup_directories() {
  echo "==> [test-and-deploy] Setup directories"
  mkdir -p "${APP_DIR}/"{certs,logs,data,nginx,secrets}
  mkdir -p "${APP_DIR}/logs/nginx"
  chmod 711 "${APP_DIR}/certs" || true
  chmod 750 "${APP_DIR}/secrets" || true
  podman unshare chmod 0775 "${APP_DIR}/logs/nginx" || true
  podman unshare chown -R 101:101 "${APP_DIR}/logs/nginx" || true
  DEPLOY_USER="$(whoami)" bash "$REPO_ROOT/scripts/ensure-podman-linger.sh"
}

require_tls_pems() {
  local cert_dir="${APP_DIR}/certs"
  if [[ ! -f "${cert_dir}/fullchain.pem" || ! -f "${cert_dir}/privkey.pem" ]]; then
    echo "ERROR: TLS PEMs missing under ${cert_dir}/" >&2
    echo "  nginx cannot start without fullchain.pem + privkey.pem (connection resets in the browser)." >&2
    echo "  Issue and install first:" >&2
    echo "    sudo ~/infra/configure-host-firewall-oneoff.sh enable permanent" >&2
    echo "    sudo ~/atelier-admin/scripts/provision-host-certs-ports.sh" >&2
    echo "    ls -la ${cert_dir}/" >&2
    exit 1
  fi
}

deploy_containers() {
  echo "==> [test-and-deploy] Deploy containers"
  set -euo pipefail
  cd "$APP_DIR"

  require_tls_pems

  podman container exists "$NGINX_CONTAINER_NAME" && podman rm -f "$NGINX_CONTAINER_NAME" || true
  podman pod exists "$POD_NAME" && podman pod rm -f "$POD_NAME" || true

  podman image exists "$NGINX_IMAGE" || { echo "Missing image: $NGINX_IMAGE" >&2; exit 1; }

  podman pod create --name "$POD_NAME" --restart=unless-stopped -p "${APP_PORT}:${APP_PORT}"

  mkdir -p "${APP_DIR}/logs/nginx"
  podman unshare chmod 0775 "${APP_DIR}/logs/nginx" || true
  podman unshare chown -R 101:101 "${APP_DIR}/logs/nginx" || true

  chmod 711 "${APP_DIR}/certs" || true
  CERT_DIR="${APP_DIR}/certs"
  for f in privkey.pem tls.key; do
    if [[ -f "${CERT_DIR}/${f}" ]]; then
      podman unshare chown 101:101 "${CERT_DIR}/${f}" || true
      podman unshare chmod 600 "${CERT_DIR}/${f}" || true
    fi
  done
  for f in fullchain.pem chain.pem cert.pem tls.crt; do
    if [[ -f "${CERT_DIR}/${f}" ]]; then
      podman unshare chown 101:101 "${CERT_DIR}/${f}" || true
      podman unshare chmod 644 "${CERT_DIR}/${f}" || true
    fi
  done

  echo "==> Render nginx runtime secrets (htpasswd + atelier bearer)"
  APP_DIR="$APP_DIR" bash "$REPO_ROOT/scripts/render-runtime-secrets.sh"
  chmod 644 "${APP_DIR}/secrets/htpasswd" || true
  chmod 600 "${APP_DIR}/secrets/atelier-bearer.inc" || true
  # nginx runs as uid 101 — readable mounts
  podman unshare chown 101:101 "${APP_DIR}/secrets/htpasswd" "${APP_DIR}/secrets/atelier-bearer.inc" || true

  podman run -d \
    --log-driver=k8s-file \
    --pod "$POD_NAME" \
    --name "$NGINX_CONTAINER_NAME" \
    --restart=unless-stopped \
    -v "${APP_DIR}/certs:/app/certs:ro,Z" \
    -v "${APP_DIR}/logs/nginx:/var/log/nginx:Z" \
    -v "${APP_DIR}/secrets/htpasswd:/etc/nginx/htpasswd:ro,Z" \
    -v "${APP_DIR}/secrets/atelier-bearer.inc:/etc/nginx/atelier-bearer.inc:ro,Z" \
    "$NGINX_IMAGE"

  podman container exists "$NGINX_CONTAINER_NAME"
  podman inspect "$NGINX_CONTAINER_NAME" --format '{{.State.Status}}' | grep -E 'running|created'

  echo "==> Created container ${NGINX_CONTAINER_NAME} (restart=unless-stopped) in pod ${POD_NAME}"
  podman ps -a --filter "name=${NGINX_CONTAINER_NAME}"
  podman logs "$NGINX_CONTAINER_NAME" || true
}

verify_deployment() {
  echo "==> [test-and-deploy] Verify deployment"
  SITE_URL="https://${DOMAIN}:${APP_PORT}/"
  echo "Probing: ${SITE_URL}"

  curl_site() {
    if [[ "$USE_LOCAL_RESOLVE" == 1 ]]; then
      curl -sk -m 5 --resolve "${DOMAIN}:${APP_PORT}:127.0.0.1" "$@"
    else
      curl -sk -m 5 "$@"
    fi
  }

  local elapsed=0
  while [[ $elapsed -lt $HEALTH_CHECK_TIMEOUT ]]; do
    code=$(curl_site -o /dev/null -w "%{http_code}" "${SITE_URL}" 2>/dev/null || echo "000")
    case "${code}" in
      200|301|302|304)
        echo "Site responded with HTTP ${code}"
        return 0
        ;;
    esac
    echo "Verify attempt (last HTTP ${code})"
    sleep "$HEALTH_CHECK_INTERVAL"
    elapsed=$((elapsed + HEALTH_CHECK_INTERVAL))
  done
  return 1
}

echo "==> Local deploy"
echo "    APP_DIR=$APP_DIR TARGET=$TARGET DEPLOY_SHA=$DEPLOY_SHA DOMAIN=$DOMAIN"

if [[ "$RUN_BUILD" -eq 1 ]]; then
  run_build_gates
  build_images
fi

if [[ "$RUN_DEPLOY" -eq 0 ]]; then
  echo "==> Build-only finished"
  exit 0
fi

setup_directories
deploy_containers

if verify_deployment; then
  echo "==> Local deploy finished successfully"
  exit 0
fi

probe="https://${DOMAIN}:${APP_PORT}/"
echo "Verify manually: curl -sk --resolve \"${DOMAIN}:${APP_PORT}:127.0.0.1\" \"${probe}\"" >&2
exit 1
