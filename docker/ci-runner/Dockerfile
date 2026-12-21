# Self-hosted GitHub Actions runner for Kilimo AI CI.
#
# GitHub-hosted runners are billing-blocked on this org, so CI runs in this
# container on a Docker host instead. The runner registers once (see
# scripts/ci-runner-up.sh), then persists its config in the `runner-home`
# named volume across restarts.
#
# TARGETARCH is provided by BuildKit (arm64 on Apple Silicon, amd64 on
# Intel/most servers) and selects the matching actions-runner binary.

FROM ubuntu:22.04

ARG RUNNER_VERSION=2.339.1
ARG TARGETARCH

RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        git \
        libicu70 \
        libssl3 \
        tar \
        gzip \
    && rm -rf /var/lib/apt/lists/*

RUN arch="${TARGETARCH:-amd64}" && \
    case "$arch" in \
        arm64) suffix=arm64 ;; \
        *) suffix=x64 ;; \
    esac && \
    useradd -m -s /bin/bash runner && \
    mkdir -p /home/runner/actions-runner && \
    curl -fsSL "https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-${suffix}-${RUNNER_VERSION}.tar.gz" \
        | tar -xz -C /home/runner/actions-runner && \
    chown -R runner:runner /home/runner

USER runner
WORKDIR /home/runner/actions-runner

COPY --chown=runner:runner entrypoint.sh /home/runner/entrypoint.sh
RUN chmod +x /home/runner/entrypoint.sh

ENTRYPOINT ["/home/runner/entrypoint.sh"]
