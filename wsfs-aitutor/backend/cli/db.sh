#!/bin/bash

# Starts the development database

source "$(dirname "${BASH_SOURCE[0]}")/instance.sh"
DOCKER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../docker" && pwd)"

docker compose -f "$DOCKER_DIR/dev.compose.yml" up db --build