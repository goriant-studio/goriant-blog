#!/usr/bin/env bash
# One-time: create a dedicated CI deploy key, authorize it on star, and store it as GitHub secrets.
# Needs: working `ssh star` and `gh auth login`. Run from repo root: bash server/deploy/setup-ci.sh
set -euo pipefail
HOST_ALIAS="${HOST_ALIAS:-star}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

ssh-keygen -q -t ed25519 -N '' -C 'github-actions goriant-api deploy' -f "$TMP/key"
ssh "$HOST_ALIAS" "grep -qxF '$(cat "$TMP/key.pub")' ~/.ssh/authorized_keys || echo '$(cat "$TMP/key.pub")' >> ~/.ssh/authorized_keys"

HOST_IP="$(ssh -G "$HOST_ALIAS" | awk '/^hostname /{print $2}')"
# Pin the host key we already trust locally (not a fresh keyscan).
KNOWN="$(ssh-keygen -F "$HOST_IP" | grep -v '^#')"
[ -n "$KNOWN" ] || { echo "no known_hosts entry for $HOST_IP — ssh $HOST_ALIAS once first"; exit 1; }

gh secret set STAR_SSH_KEY < "$TMP/key"
gh secret set STAR_HOST --body "$HOST_IP"
gh secret set STAR_KNOWN_HOSTS --body "$KNOWN"
echo "done: STAR_SSH_KEY, STAR_HOST, STAR_KNOWN_HOSTS set; key authorized on $HOST_ALIAS"
