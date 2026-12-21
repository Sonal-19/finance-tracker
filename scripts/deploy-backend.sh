#!/usr/bin/env bash
set -euo pipefail

# Deploys the API to prod (hishivam): build, pg_dump backup, schema push through an SSH tunnel,
# upload a new release, swap `current`, restart, health check, roll back if it doesn't come up.
# `--rollback` points `current` at the previous release and restarts.
#
# The release is one file, `spentowl-api`: a standalone executable from `bun build --compile
# --trim` (Bun's runtime with the APIs the API never calls left out), built for linux-x64, so the
# server needs no Bun at all.

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."
. scripts/prod-env.sh

restart_and_check() {
  ssh "$REMOTE" bash <<REMOTE_EOF
    set -e
    systemctl restart $SERVICE
    for i in \$(seq 1 20); do
      sleep 1
      curl -fsS -o /dev/null http://127.0.0.1:$PORT/health && { echo "✅ Healthy on port $PORT (\${i}s)"; exit 0; }
    done
    echo "❌ $SERVICE not healthy after 20s"
    # The journal can hold user data; keep it out of (public) CI logs.
    if [ -z "${GITHUB_ACTIONS:-}" ]; then journalctl -u $SERVICE -n 30 --no-pager -o cat; else echo "See: bun run server:logs"; fi
    exit 1
REMOTE_EOF
}

if [ "${1:-}" = "--rollback" ]; then
  log "⏪ Rolling back $SERVICE to the previous release..."
  ssh "$REMOTE" bash <<REMOTE_EOF
    set -e
    live="\$(readlink -f $APP_DIR/current)"
    # Only compiled releases: the unit runs ./$BINARY (older ones held server.js for bun run).
    prev="\$(ls -1dt $APP_DIR/releases/*/ | sed 's#/\$##' | while read -r d; do [ "\$(readlink -f "\$d")" != "\$live" ] && [ -x "\$d/$BINARY" ] && echo "\$d"; done | head -1)"
    [ -n "\$prev" ] || { echo "❌ No other compiled release to roll back to"; exit 1; }
    ln -sfn "releases/\$(basename "\$prev")" $APP_DIR/current.tmp && mv -T $APP_DIR/current.tmp $APP_DIR/current
    echo "current → \$(basename "\$prev") (was \$(basename "\$live"))"
REMOTE_EOF
  restart_and_check
  exit 0
fi

log "📦 Building server ($BUILD_TARGET)..."
rm -f "apps/api/dist/$BINARY"
(cd apps/api && bun run build --target="$BUILD_TARGET")
[ -x "apps/api/dist/$BINARY" ] || { err "❌ Build failed! dist/$BINARY not found."; exit 1; }

# ====== DATABASE: backup, then push schema (via SSH tunnel to prod postgres) ======
# Never seeds: `db:seed` truncates every table. Use `bun run deploy:seed` once for demo data.
log "🗄️  Backing up prod database..."
backup_prod_db predeploy

log "🗄️  Opening tunnel and syncing schema..."
PROD_DB_URL="$(prod_db_url)"
open_tunnel
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:move-user-config)
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:push)
close_tunnel
log "✅ Database schema up to date"

REL="$(date -u +%Y%m%d-%H%M%S)"
log "📤 Uploading release $REL to $REMOTE..."
ssh "$REMOTE" "install -d -m755 $APP_DIR/releases/$REL"
scp -q "apps/api/dist/$BINARY" "$REMOTE:$APP_DIR/releases/$REL/$BINARY"
scp -q "deploy/$SERVICE.service" "$REMOTE:/tmp/$SERVICE.service"

log "🔄 Switching to $REL and restarting..."
ssh "$REMOTE" bash <<REMOTE_EOF
  set -e
  chmod 755 $APP_DIR/releases/$REL/$BINARY
  UNIT=/etc/systemd/system/$SERVICE.service
  rm -f /tmp/$SERVICE.service.prev
  # Install/refresh the unit only when it changed; keep the old one for the put-back below.
  if ! cmp -s /tmp/$SERVICE.service "\$UNIT"; then
    echo "📝 Updating systemd unit"
    [ -f "\$UNIT" ] && cp "\$UNIT" /tmp/$SERVICE.service.prev
    mv /tmp/$SERVICE.service "\$UNIT"
    systemctl daemon-reload
    systemctl enable $SERVICE
  else
    rm -f /tmp/$SERVICE.service
  fi
  readlink $APP_DIR/current > /tmp/$SERVICE.prev
  ln -sfn releases/$REL $APP_DIR/current.tmp && mv -T $APP_DIR/current.tmp $APP_DIR/current
REMOTE_EOF

if ! restart_and_check; then
  err "⏪ New release unhealthy; putting the previous one back..."
  ssh "$REMOTE" bash <<REMOTE_EOF
    set -e
    prev="\$(cat /tmp/$SERVICE.prev)"; [ -n "\$prev" ]
    # The unit changed with this release: the previous release needs the previous unit.
    if [ -f /tmp/$SERVICE.service.prev ]; then
      mv /tmp/$SERVICE.service.prev /etc/systemd/system/$SERVICE.service && systemctl daemon-reload
    fi
    ln -sfn "\$prev" $APP_DIR/current.tmp && mv -T $APP_DIR/current.tmp $APP_DIR/current
    rm -rf $APP_DIR/releases/$REL
    systemctl restart $SERVICE
    echo "current → \$prev"
REMOTE_EOF
  exit 1
fi

ssh "$REMOTE" bash <<REMOTE_EOF
$(prune_releases_sh "$APP_DIR")
REMOTE_EOF

log "✅ Backend deployed ($REL): https://spentowl.com/api/"
echo "  Logs:     bun run server:logs"
echo "  Status:   bun run server:status"
echo "  Rollback: bun run deploy:backend -- --rollback"
