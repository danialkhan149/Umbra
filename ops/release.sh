#!/usr/bin/env bash
set -euo pipefail
: "${IMAGE:?provide an immutable image reference}"
: "${RELEASE_DIR:?private path on release host}"
test -s "$RELEASE_DIR/.env"
previous=$(cat "$RELEASE_DIR/active" 2>/dev/null || true)
compose() { docker compose --env-file "$RELEASE_DIR/.env" -p umbra "$@"; }
launch() {
  export IMAGE="$1" RELEASE="${1##*@}"
  compose up -d --no-build --wait --wait-timeout 150 || return 1
  compose exec -T edge nginx -s reload || return 1
  curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8080/health | grep -F "$RELEASE" || return 1
  BASE_URL=http://127.0.0.1:8080 node --env-file="$RELEASE_DIR/.env" scripts/rehearsal.cjs || return 1
}
export IMAGE
docker pull "$IMAGE"
compose up -d db --wait
for sql in ops/schema.sql ops/002.sql ops/003.sql; do
  compose exec -T db psql -U sky -v ON_ERROR_STOP=1 < "$sql"
done
if launch "$IMAGE"; then
  printf '%s\n' "$IMAGE" > "$RELEASE_DIR/active"
else
  if [ -n "$previous" ]; then launch "$previous"; fi
  exit 1
fi
