#!/usr/bin/env bash
set -euo pipefail

# ====== CONFIG ======
REMOTE="${REMOTE:-root@oc}"
REMOTE_DIR="/root/finance-tracker/server"
SERVICE="finance-tracker-api"
PORT="4300"
TUNNEL_PORT=15434

log() { echo -e "\033[0;32m$1\033[0m"; }
err() { echo -e "\033[0;31m$1\033[0m"; }

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."

log "📦 Building server..."
(cd apps/api && bun run build)
[ -f apps/api/server.js ] || { err "❌ Build failed! server.js not found."; exit 1; }

# ====== DATABASE: backup, then push schema (via SSH tunnel to prod postgres) ======
# Never seeds: `db:seed` truncates every table. Use `bun run deploy:seed` once for demo data.
log "🗄️  Backing up prod database..."
ssh "$REMOTE" "mkdir -p /root/backups && set -a && . $REMOTE_DIR/.env && set +a && pg_dump -Fc \"\${DATABASE_URL%%\?*}\" -f /root/backups/finance-tracker-\$(date +%Y%m%d-%H%M%S).dump"

log "🗄️  Opening tunnel and syncing schema..."
PROD_DB_URL="$(ssh "$REMOTE" "set -a && . $REMOTE_DIR/.env && set +a && printf %s \"\$DATABASE_URL\"" | sed "s#@localhost:5432/#@127.0.0.1:$TUNNEL_PORT/#")"
# The repo is public, so are its Actions logs: never let the URL or its password show.
if [ -n "${GITHUB_ACTIONS:-}" ]; then
  echo "::add-mask::$PROD_DB_URL"
  DB_PASS="$(printf %s "$PROD_DB_URL" | sed -nE 's#^[a-z]+://[^:/@]+:([^@]+)@.*#\1#p')"
  [ -n "$DB_PASS" ] && echo "::add-mask::$DB_PASS"
fi
# Reuse a tunnel that's already open on the port; only close one we opened.
TUNNEL_PID=""
if ! nc -z 127.0.0.1 "$TUNNEL_PORT" 2>/dev/null; then
  ssh -f -N -o ExitOnForwardFailure=yes -L "$TUNNEL_PORT:127.0.0.1:5432" "$REMOTE"
  TUNNEL_PID="$(pgrep -f "ssh -f -N .*-L $TUNNEL_PORT:127.0.0.1:5432" | head -1)"
fi
trap '[ -n "$TUNNEL_PID" ] && kill "$TUNNEL_PID" 2>/dev/null || true' EXIT
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:move-user-config)
(cd apps/api && DATABASE_URL="$PROD_DB_URL" bun run db:push)
[ -n "$TUNNEL_PID" ] && kill "$TUNNEL_PID" 2>/dev/null || true
log "✅ Database schema up to date"

log "📤 Copying files to $REMOTE..."
ssh "$REMOTE" "mkdir -p $REMOTE_DIR"
scp apps/api/server.js "$REMOTE:$REMOTE_DIR/"
scp "scripts/$SERVICE.service" "$REMOTE:/tmp/$SERVICE.service"

log "🔄 Restarting server..."
ssh "$REMOTE" bash <<REMOTE_EOF
  set -e
  UNIT=/etc/systemd/system/$SERVICE.service

  # Install/refresh the unit only when it changed.
  if ! cmp -s /tmp/$SERVICE.service "\$UNIT"; then
    echo "📝 Updating systemd unit"
    mv /tmp/$SERVICE.service "\$UNIT"
    systemctl daemon-reload
    systemctl enable $SERVICE
  else
    rm -f /tmp/$SERVICE.service
  fi

  if tmux has-session -t "=$SERVICE" 2>/dev/null; then
    echo "❌ Old tmux session '$SERVICE' still running. Run: bun run setup:server"
    exit 1
  fi

  systemctl restart $SERVICE
  sleep 3

  if ! systemctl is-active --quiet $SERVICE; then
    echo "❌ $SERVICE failed to start"
    # server.log can hold user data; keep it out of (public) CI logs.
    if [ -z "${GITHUB_ACTIONS:-}" ]; then tail -30 "$REMOTE_DIR/server.log"; else echo "See: bun run server:logs"; fi
    exit 1
  fi
  echo "✅ $SERVICE restarted"
  curl -fsS http://127.0.0.1:$PORT/health >/dev/null && echo "✅ Healthy on port $PORT" || echo "⚠️  Health check failed (server may still be starting)"
REMOTE_EOF

log "✅ Backend deployed: https://spentowl.com/api/"
echo "  Logs:    bun run server:logs"
echo "  Status:  bun run server:status"
echo "  Restart: bun run server:restart"
