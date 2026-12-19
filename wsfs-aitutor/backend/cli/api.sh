#!/bin/bash

source "$(dirname "${BASH_SOURCE[0]}")/instance.sh"
DOCKER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../docker" && pwd)"

docker compose -f "$DOCKER_DIR/openapi.compose.yml" up api --build --force-recreate