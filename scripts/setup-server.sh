#!/usr/bin/env bash
set -euo pipefail

# One-time migration: move the prod API from the tmux session to systemd
# so it starts at boot and restarts on crashes. Safe to re-run (it just
# reinstalls the unit and logrotate config).

# ====== CONFIG ======
REMOTE="root@oc"
REMOTE_DIR="/root/finance-tracker/server"
SERVICE="finance-tracker-api"
TMUX_SESSION="finance-tracker-api"
PORT="4300"

log() { echo -e "\033[0;32m$1\033[0m"; }

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."

log "🛠  Installing systemd service '$SERVICE' on $REMOTE"

scp "scripts/$SERVICE.service" "$REMOTE:/etc/systemd/system/$SERVICE.service"
# systemd appends to server.log forever; rotate it (copytruncate keeps the open fd valid)
scp "scripts/$SERVICE.logrotate" "$REMOTE:/etc/logrotate.d/$SERVICE"

ssh "$REMOTE" bash <<EOF
  set -e
  systemctl daemon-reload
  systemctl enable $SERVICE

  # Stop the old tmux daemon (its trap stops the bun process too)
  if tmux has-session -t "=$TMUX_SESSION" 2>/dev/null; then
    echo "⏹  Stopping tmux session '$TMUX_SESSION'..."
    tmux kill-session -t "=$TMUX_SESSION"
    for i in \$(seq 1 15); do
      ss -ltn "sport = :$PORT" | grep -q LISTEN || break
      sleep 1
    done
  fi

  if ss -ltn "sport = :$PORT" | grep -q LISTEN; then
    echo "❌ Port $PORT is still in use; not starting $SERVICE"
    ss -ltnp "sport = :$PORT"
    exit 1
  fi

  rm -f "$REMOTE_DIR/server.pid" "$REMOTE_DIR/run-server-daemon.sh"
  systemctl restart $SERVICE
  sleep 3

  systemctl is-active --quiet $SERVICE || { echo "❌ $SERVICE failed to start"; tail -30 "$REMOTE_DIR/server.log"; exit 1; }
  curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null && echo "✅ Health check passed on port $PORT" || echo "⚠️  Health check failed (server may still be starting)"
  echo "enabled at boot: \$(systemctl is-enabled $SERVICE)"
EOF

log "✅ $SERVICE is managed by systemd"
echo "  Status:  bun run server:status"
echo "  Logs:    bun run server:logs"
echo "  Restart: bun run server:restart"
