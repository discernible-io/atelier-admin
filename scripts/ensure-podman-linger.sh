#!/usr/bin/env bash
# Keep rootless Podman containers running after SSH/Cursor logout and across reboot.
#
# unless-stopped only survives reboot when BOTH are true:
#   1. loginctl linger for the deploy user
#   2. systemctl --user enable podman-restart.service
#
# Usage (on the deploy host, as the deploy user):
#   DEPLOY_USER="$(whoami)" bash scripts/ensure-podman-linger.sh
# CI pipes this file over SSH with DEPLOY_USER set to the SSH user.
#
#   SKIP_LINGER=1 Skip (rootful Podman / other supervisor).
set -euo pipefail

if [ "${SKIP_LINGER:-0}" = "1" ]; then
  echo "ensure-podman-linger: SKIP_LINGER=1, skipping"
  exit 0
fi

if ! command -v loginctl >/dev/null 2>&1; then
  echo "ensure-podman-linger: loginctl not found" >&2
  exit 1
fi

DEPLOY_USER="${DEPLOY_USER:-$(whoami)}"

linger_is_yes() {
  loginctl show-user "$DEPLOY_USER" -p Linger 2>/dev/null | grep -qx "Linger=yes"
}

if linger_is_yes; then
  echo "ensure-podman-linger: Linger already yes for ${DEPLOY_USER}"
else
  if loginctl enable-linger "$DEPLOY_USER"; then
    :
  elif command -v sudo >/dev/null 2>&1 && sudo loginctl enable-linger "$DEPLOY_USER"; then
    :
  else
    echo "ensure-podman-linger: failed to enable linger for ${DEPLOY_USER}" >&2
    exit 1
  fi

  if ! linger_is_yes; then
    echo "ensure-podman-linger: Linger is not yes after enable for ${DEPLOY_USER}" >&2
    exit 1
  fi
  echo "ensure-podman-linger: Linger=yes for ${DEPLOY_USER}"
fi

# Boot autostart for containers with --restart=unless-stopped / always
if command -v systemctl >/dev/null 2>&1; then
  if systemctl --user list-unit-files podman-restart.service &>/dev/null; then
    systemctl --user daemon-reload 2>/dev/null || true
    if systemctl --user list-unit-files podman.socket &>/dev/null; then
      systemctl --user enable --now podman.socket 2>/dev/null || true
    fi
    if systemctl --user enable --now podman-restart.service; then
      echo "ensure-podman-linger: podman-restart.service enabled for ${DEPLOY_USER}"
    else
      echo "ensure-podman-linger: warning: failed to enable podman-restart.service" >&2
    fi
  else
    echo "ensure-podman-linger: warning: podman-restart.service not found" >&2
  fi
fi
