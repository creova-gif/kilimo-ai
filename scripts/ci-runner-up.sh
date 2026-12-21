#!/usr/bin/env bash
# Starts the self-hosted CI runner container for this repo.
# Fetches a fresh runner registration token (valid ~1h) via gh, builds the
# image, and starts the container. Safe to re-run: if the runner is already
# registered inside the volume, the token is unused.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="${CI_REPO:-creova-gif/kilimo-ai}"

echo "→ Fetching runner registration token for $REPO"
export RUNNER_TOKEN
RUNNER_TOKEN="$(gh api -X POST "repos/$REPO/actions/runners/registration-token" --jq .token)"

echo "→ Building and starting runner container"
docker compose -f docker/ci-runner/docker-compose.yml up -d --build

echo "→ Runner logs (Ctrl-C to detach):"
echo "    docker logs -f kilimo-ci-runner"
echo "→ Verify registration:"
echo "    gh api repos/$REPO/actions/runners --jq '.runners[] | {name, status, labels: [.labels[].name]}'"
