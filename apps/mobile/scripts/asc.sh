#!/usr/bin/env bash
# Minimal App Store Connect API client for CI (the iOS twin of play.sh).
# Needs ASC_KEY_PATH (.p8), ASC_KEY_ID and ASC_ISSUER_ID (a team key).
#
#   scripts/asc.sh latest-build-number   # highest build number uploaded for the app (any version)
#   scripts/asc.sh next-build-number     # that + 1
set -euo pipefail

BUNDLE_ID="${ASC_BUNDLE_ID:-lol.u4.ft}"
API="https://api.appstoreconnect.apple.com/v1"

# ES256 JWT, 20 minutes. openssl signs (DER); python turns it into raw r||s.
token() {
  python3 -I - "$ASC_KEY_PATH" "$ASC_KEY_ID" "$ASC_ISSUER_ID" <<'PY'
import base64, json, subprocess, sys, time
key, kid, iss = sys.argv[1:4]
b64 = lambda d: base64.urlsafe_b64encode(d).rstrip(b"=").decode()
now = int(time.time())
head = b64(json.dumps({"alg": "ES256", "kid": kid, "typ": "JWT"}).encode())
body = b64(json.dumps({"iss": iss, "aud": "appstoreconnect-v1", "iat": now, "exp": now + 1200}).encode())
signing_input = f"{head}.{body}".encode()
der = subprocess.run(["openssl", "dgst", "-sha256", "-sign", key], input=signing_input,
                     capture_output=True, check=True).stdout
def read_int(d, i):
    assert d[i] == 2
    n = d[i + 1]
    return int.from_bytes(d[i + 2:i + 2 + n], "big"), i + 2 + n
r, i = read_int(der, 2)
s, _ = read_int(der, i)
print(f"{head}.{body}.{b64(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))}")
PY
}

req() { curl -fsS -H "Authorization: Bearer $TOKEN" "$@"; }

latest_build_number() {
  local app
  app=$(req "$API/apps?filter%5BbundleId%5D=$BUNDLE_ID&limit=1" | jq -r '.data[0].id // empty')
  [[ -n "$app" ]] || { echo "no app with bundle id $BUNDLE_ID" >&2; exit 1; }
  # Newest 200 uploads, including processing and expired ones.
  req "$API/builds?filter%5Bapp%5D=$app&sort=-uploadedDate&limit=200&fields%5Bbuilds%5D=version" |
    jq '[.data[].attributes.version | tonumber? // empty] | max // 0'
}

case "${1:-}" in
  latest-build-number | next-build-number)
    TOKEN=$(token)
    latest=$(latest_build_number)
    if [[ "$1" == latest-build-number ]]; then echo "$latest"; else echo $((latest + 1)); fi
    ;;
  *)
    echo "usage: $0 latest-build-number | next-build-number" >&2
    exit 1
    ;;
esac
