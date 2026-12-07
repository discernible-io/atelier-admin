#!/usr/bin/env bash
# Provision TLS + host firewall for atelier-admin using ~/infra scripts.
# Must run as root. Requires DNS A records for cert names → this host.
#
# Usage:
#   sudo ./scripts/provision-host-certs-ports.sh
#   sudo ./scripts/provision-host-certs-ports.sh --skip-cert
#
set -euo pipefail

SKIP_CERT=0
for arg in "$@"; do
  case "$arg" in
    --skip-cert) SKIP_CERT=1 ;;
    -h|--help)
      sed -n '1,12p' "$0"
      exit 0
      ;;
    *)
      echo "Unknown arg: $arg" >&2
      exit 1
      ;;
  esac
done

if [[ "${EUID:-0}" -ne 0 ]]; then
  echo "Run as root: sudo $0 $*" >&2
  exit 1
fi

INFRA_REPO="${INFRA_REPO:-/home/dedalo43/infra}"
APP_DIR="${APP_DIR:-/home/dedalo43/atelier-admin-app}"
CERT_PRIMARY="${CERT_PRIMARY:-admin.atelier.dihola.io}"

# shellcheck source=/dev/null
source "$INFRA_REPO/infra-env-helper.sh"

echo "==> Bootstrap app dir layout"
"$INFRA_REPO/bootstrap-app-dir-layout.sh" "$APP_DIR"

if [[ "$SKIP_CERT" -eq 0 ]]; then
  echo "==> Let's Encrypt: $CERT_PRIMARY (+ SANs from INFRA_CERT_SAN_DOMAINS)"
  "$INFRA_REPO/generate-cert-letsencrypt.sh" "$CERT_PRIMARY" "${INFRA_CERT_EMAIL:-admin@dihola.io}"

  echo "==> Install LE certs into *-app/certs (incl. atelier-admin-app)"
  "$INFRA_REPO/install-certs-to-apps.sh"
else
  echo "==> Skipping certificate generation (--skip-cert)"
fi

if [[ ! -f "$APP_DIR/certs/fullchain.pem" || ! -f "$APP_DIR/certs/privkey.pem" ]]; then
  echo "ERROR: $APP_DIR/certs/ still missing fullchain.pem / privkey.pem after provision." >&2
  echo "  Fix host firewall multiport (≤15) then retry:" >&2
  echo "    sudo $INFRA_REPO/configure-host-firewall-oneoff.sh enable permanent" >&2
  echo "    sudo $0" >&2
  exit 1
fi

echo "==> Persist host firewall allowlist (includes atelier-admin :9743)"
"$INFRA_REPO/configure-host-firewall-oneoff.sh" enable permanent

echo "==> Port-forward status"
"$INFRA_REPO/configure-port-forwarding-oneoff.sh" status || true

echo ""
echo "Done."
echo "  Cert app dir: $APP_DIR/certs"
echo "  Public URL: https://admin.atelier.dihola.io:9743 (development + main share host :9743)"
echo "  Redeploy admin:  cd ~/atelier-admin && ./scripts/deploy-local-podman.sh"
echo ""
echo "Note: ensure admin.atelier.dihola.io + port 9743 are in ~/infra-app/infra-env-helper.sh before first main deploy."
