#!/usr/bin/env bash
set -euo pipefail

# Deploys the web app to prod (hishivam) as a new release in /var/www/spentowl.com/releases and swaps
# `current` atomically. The new release starts as a hard-link copy of the live one, so hashed assets
# of earlier builds stay served (tabs that are already open keep working); index.html and the other
# root files are replaced.
#   --nginx     also install deploy/nginx/* (vhost + headers snippet), nginx -t, reload
#   --rollback  point `current` at the previous release

cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.."
. scripts/prod-env.sh
BUILD_DIR="apps/web/dist"

if [ "${1:-}" = "--rollback" ]; then
  ssh "$REMOTE" bash <<REMOTE_EOF
    set -e
    live="\$(readlink -f $WEB_DIR/current)"
    prev="\$(ls -1dt $WEB_DIR/releases/*/ | sed 's#/\$##' | while read -r d; do [ "\$(readlink -f "\$d")" != "\$live" ] && echo "\$d"; done | head -1)"
    [ -n "\$prev" ] || { echo "❌ No other release to roll back to"; exit 1; }
    ln -sfn "releases/\$(basename "\$prev")" $WEB_DIR/current.tmp && mv -T $WEB_DIR/current.tmp $WEB_DIR/current
    echo "current → \$(basename "\$prev") (was \$(basename "\$live"))"
REMOTE_EOF
  exit 0
fi

if [ "${1:-}" = "--nginx" ]; then
  log "🌐 Installing nginx config..."
  scp -q deploy/nginx/spentowl.com.conf "$REMOTE:/tmp/spentowl.com.conf"
  scp -q deploy/nginx/spentowl-headers.conf "$REMOTE:/tmp/spentowl-headers.conf"
  ssh "$REMOTE" bash <<'REMOTE_EOF'
    set -e
    V=/etc/nginx/conf.d/spentowl.com.conf H=/etc/nginx/snippets/spentowl-headers.conf
    cp -a "$V" /tmp/spentowl.com.conf.bak; cp -a "$H" /tmp/spentowl-headers.conf.bak
    mv /tmp/spentowl.com.conf "$V"; mv /tmp/spentowl-headers.conf "$H"
    if nginx -t 2>/dev/null; then systemctl reload nginx && echo "✅ nginx reloaded"
    else nginx -t || true; mv /tmp/spentowl.com.conf.bak "$V"; mv /tmp/spentowl-headers.conf.bak "$H"
         echo "❌ nginx -t failed; old config kept"; exit 1; fi
REMOTE_EOF
fi

log "🔨 Building frontend..."
rm -rf "$BUILD_DIR"
(cd apps/web && bun run build)
[ -d "$BUILD_DIR" ] || { err "❌ Build failed! dist/ not found."; exit 1; }

REL="$(date -u +%Y%m%d-%H%M%S)"
NEW="$WEB_DIR/releases/$REL"
log "📂 Release $REL: copying the live release, then syncing the build..."
trap 'err "❌ Failed before the switch; removing $NEW"; ssh "$REMOTE" "rm -rf -- $NEW"' ERR
ssh "$REMOTE" "install -d -m755 $WEB_DIR/releases && if [ -d $WEB_DIR/current/ ]; then cp -al $WEB_DIR/current/ $NEW; else install -d -m755 $NEW; fi"
# Hashed assets: add, never delete (earlier builds' chunks stay for open tabs).
[ -d "$BUILD_DIR/assets" ] && rsync -a --exclude=".DS_Store" "$BUILD_DIR/assets/" "$REMOTE:$NEW/assets/"
# Everything else mirrors the build. rsync writes a new file and renames it over the old one (never
# edits a hard-linked file in place), so the live release is untouched until `current` moves.
rsync -a --delete --exclude="assets/" --exclude=".DS_Store" "$BUILD_DIR/" "$REMOTE:$NEW/"

ssh "$REMOTE" bash <<REMOTE_EOF
  set -e
  chown -R root:root $NEW && chmod -R u=rwX,go=rX $NEW
  ln -sfn releases/$REL $WEB_DIR/current.tmp && mv -T $WEB_DIR/current.tmp $WEB_DIR/current
  echo "current → $REL"
$(prune_releases_sh "$WEB_DIR")
REMOTE_EOF
trap - ERR

curl -fsS -o /dev/null https://spentowl.com/ && log "✅ Frontend deployed ($REL): https://spentowl.com" \
  || err "⚠️  https://spentowl.com/ did not answer 200"
