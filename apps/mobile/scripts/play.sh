#!/bin/bash
# Minimal Google Play Developer API client (edits API) for CI.
# Needs PLAY_ACCESS_TOKEN with the androidpublisher scope.
#
#   scripts/play.sh latest-version-code        # prints highest versionCode on any track
#   scripts/play.sh next-version-code          # prints highest versionCode on any track + 1
#   scripts/play.sh upload <app.aab> <track>   # uploads bundle and releases it on <track>
set -euo pipefail

PACKAGE="${PLAY_PACKAGE:-lol.u4.ft}"
API="https://androidpublisher.googleapis.com/androidpublisher/v3/applications/$PACKAGE"
UPLOAD_API="https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/$PACKAGE"
AUTH="Authorization: Bearer $PLAY_ACCESS_TOKEN"

req() { curl -fsS -H "$AUTH" "$@"; }

new_edit() { req -X POST "$API/edits" | jq -r .id; }

latest_version_code() {
  local edit max
  edit=$(new_edit)
  max=$(req "$API/edits/$edit/tracks" | jq '[.tracks[].releases[]?.versionCodes[]? | tonumber] | max // 0')
  req -X DELETE "$API/edits/$edit" >/dev/null
  echo "$max"
}

case "${1:-}" in
  latest-version-code)
    latest_version_code
    ;;
  next-version-code)
    echo $(($(latest_version_code) + 1))
    ;;
  upload)
    aab="$2"
    track="$3"
    edit=$(new_edit)
    echo "▸ Uploading $aab (edit $edit)" >&2
    code=$(req -X POST -H "Content-Type: application/octet-stream" \
      --data-binary "@$aab" "$UPLOAD_API/edits/$edit/bundles?uploadType=media" | jq -r .versionCode)
    echo "▸ Releasing versionCode $code to $track" >&2
    req -X PUT -H "Content-Type: application/json" "$API/edits/$edit/tracks/$track" \
      -d "{\"track\":\"$track\",\"releases\":[{\"versionCodes\":[\"$code\"],\"status\":\"completed\"}]}" >/dev/null
    req -X POST "$API/edits/$edit:commit" >/dev/null
    echo "✓ versionCode $code live on $track" >&2
    ;;
  *)
    echo "usage: $0 latest-version-code | next-version-code | upload <aab> <track>" >&2
    exit 1
    ;;
esac
