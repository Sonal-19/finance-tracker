# Sourced by the deploy-* scripts: where prod lives and how to reach its database.
# Prod is hishivam (Tailscale SSH, tailnet bombay-beaufort). Layout:
#   /opt/spentowl/releases/<UTC ts>/spentowl-api, /opt/spentowl/current → live API release
#     (a standalone `bun build --compile --trim` executable; the server needs no Bun)
#   /var/www/spentowl.com/releases/<UTC ts>/, /var/www/spentowl.com/current → live web release
#   /etc/spentowl/env (root, 600): the API's env, read by systemd (EnvironmentFile)
#   systemd unit spentowl-api (deploy/spentowl-api.service), user spentowl, port 4300 on localhost
#   Postgres 19 database + role "spentowl"; backups in /root/backups

REMOTE="${REMOTE:-root@hishivam}"
SERVICE="spentowl-api"
APP_DIR="/opt/spentowl"
BINARY="spentowl-api"
BUILD_TARGET="bun-linux-x64" # hishivam: x86_64 with AVX2
WEB_DIR="/var/www/spentowl.com"
ENV_FILE="/etc/spentowl/env"
DB_NAME="spentowl"
PORT="4300"
TUNNEL_PORT=15434
KEEP_RELEASES=5

log() { echo -e "\033[0;32m$1\033[0m"; }
err() { echo -e "\033[0;31m$1\033[0m"; }

# The prod DATABASE_URL, rewritten to go through the local tunnel. Never printed; masked in CI
# (the repo is public, so are its Actions logs).
prod_db_url() {
  local url pass
  url="$(ssh "$REMOTE" "sed -n 's/^DATABASE_URL=//p' $ENV_FILE" | sed "s#@localhost:5432/#@127.0.0.1:$TUNNEL_PORT/#")"
  [ -n "$url" ] || { err "❌ No DATABASE_URL in $REMOTE:$ENV_FILE"; return 1; }
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    echo "::add-mask::$url" >&2
    pass="$(printf %s "$url" | sed -nE 's#^[a-z]+://[^:/@]+:([^@]+)@.*#\1#p')"
    [ -n "$pass" ] && echo "::add-mask::$pass" >&2
  fi
  printf %s "$url"
}

# pg_dump the prod DB on the server into /root/backups/spentowl-<label>-<ts>.dump.
backup_prod_db() {
  ssh "$REMOTE" "install -d -m700 /root/backups && f=/root/backups/$DB_NAME-$1-\$(date -u +%Y%m%d-%H%M%S).dump && sudo -u postgres pg_dump -Fc $DB_NAME > \$f && chmod 600 \$f && echo \"backup: \$f (\$(du -h \$f | cut -f1))\""
}

# Opens an SSH tunnel to prod Postgres on $TUNNEL_PORT (reusing one that is already open) and
# closes it on exit if we opened it.
TUNNEL_PID=""
open_tunnel() {
  if ! nc -z 127.0.0.1 "$TUNNEL_PORT" 2>/dev/null; then
    ssh -f -N -o ExitOnForwardFailure=yes -L "$TUNNEL_PORT:127.0.0.1:5432" "$REMOTE"
    TUNNEL_PID="$(pgrep -f "ssh -f -N .*-L $TUNNEL_PORT:127.0.0.1:5432" | head -1)"
  fi
  trap close_tunnel EXIT
}
close_tunnel() { [ -n "$TUNNEL_PID" ] && kill "$TUNNEL_PID" 2>/dev/null; TUNNEL_PID=""; true; }

# Remote shell snippet: keep the newest $KEEP_RELEASES releases in $1/releases by age (mtime), never
# the live one. Release names are UTC; never sort by name across timezones.
prune_releases_sh() {
  cat <<SH
live="\$(readlink -f $1/current)"
ls -1dt $1/releases/*/ 2>/dev/null | tail -n +$((KEEP_RELEASES + 1)) | while read -r d; do
  d="\${d%/}"; [ "\$(readlink -f "\$d")" = "\$live" ] && continue; rm -rf -- "\$d"; echo "pruned \$d"
done
SH
}
