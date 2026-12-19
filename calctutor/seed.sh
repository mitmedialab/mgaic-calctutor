#!/usr/bin/env bash
# Seed CalcTutor (a calculus course, its activities and its tutor) into a
# running wsfs-aitutor backend. See seed.py for what it makes.
#
#   ./calctutor/seed.sh                           # the dev stack's backend
#   CALCTUTOR_GUEST_LINKS=1 ./calctutor/seed.sh   # also allow guest links
#   AI_TUTOR_BACKEND_CONTAINER=name ./calctutor/seed.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTAINER="${AI_TUTOR_BACKEND_CONTAINER:-wsfs-aitutor-backend}"
if ! docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null | grep -q true; then
    echo "The backend ($CONTAINER) isn't running. Start it first: (cd wsfs-aitutor && ./dev.sh)" >&2
    exit 1
fi
docker exec "$CONTAINER" rm -rf /tmp/calctutor
docker cp "$HERE" "$CONTAINER:/tmp/calctutor"
docker exec -w /app \
    -e CALCTUTOR_GUEST_LINKS="${CALCTUTOR_GUEST_LINKS:-}" \
    -e CALCTUTOR_MODEL="${CALCTUTOR_MODEL:-gemini-3.8-flash}" \
    "$CONTAINER" python /tmp/calctutor/seed.py
