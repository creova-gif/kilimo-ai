#!/usr/bin/env bash
# Registers the runner on first boot (requires RUNNER_TOKEN), then executes
# jobs forever. Registration state (.runner/.credentials*) is mirrored to
# /state so it survives container recreation; the token is only needed once.
set -euo pipefail

RUNNER_ROOT=/home/runner/actions-runner
STATE=/state
cd "$RUNNER_ROOT"

STATE_FILES=(.runner .credentials .credentials_rsaparams .env .path)

restore_state() {
  for f in "${STATE_FILES[@]}"; do
    [ -f "$STATE/$f" ] && cp "$STATE/$f" .
  done
}

persist_state() {
  mkdir -p "$STATE"
  for f in "${STATE_FILES[@]}"; do
    [ -f "$f" ] && cp "$f" "$STATE/"
  done
}

if [ -f "$STATE/.runner" ]; then
  restore_state
elif [ ! -f .runner ]; then
  if [ -z "${RUNNER_TOKEN:-}" ]; then
    echo "error: RUNNER_TOKEN is required for first-time registration." >&2
    echo "Run ./scripts/ci-runner-up.sh instead of docker compose up directly." >&2
    exit 1
  fi

  ./config.sh \
    --url "${REPO_URL}" \
    --token "${RUNNER_TOKEN}" \
    --name "${RUNNER_NAME:-kilimo-docker-runner}" \
    --labels "${RUNNER_LABELS:-kilimo}" \
    --unattended \
    --replace
  persist_state
fi

exec ./run.sh
