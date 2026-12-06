#!/usr/bin/env bash
# Uploads the Android upload-key secrets the mobile release workflow signs
# with (.github/workflows/mobile-release.yml), straight from this Mac:
#   ANDROID_KEYSTORE_B64        ~/.android-keys/spentowl-upload.jks, base64
#   ANDROID_KEYSTORE_PASSWORD   SPENTOWL_UPLOAD_STORE_PASSWORD   ┐ from
#   ANDROID_KEY_ALIAS           SPENTOWL_UPLOAD_KEY_ALIAS        │ ~/.gradle/
#   ANDROID_KEY_PASSWORD        SPENTOWL_UPLOAD_KEY_PASSWORD     ┘ gradle.properties
# Nothing is printed. Needs a `gh` login with admin on the repo
# (`gh auth switch` / `gh auth login`). Usage: bash scripts/set-android-secrets.sh
set -euo pipefail

REPO="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
PROPS="${GRADLE_PROPS:-$HOME/.gradle/gradle.properties}"

prop() {
  local v
  v=$(grep -E "^$1=" "$PROPS" | head -1 | cut -d= -f2-)
  [[ -n "$v" ]] || { echo "✗ $1 missing from $PROPS" >&2; exit 1; }
  printf '%s' "$v"
}

KEYSTORE="$(prop SPENTOWL_UPLOAD_STORE_FILE)"
KEYSTORE="${KEYSTORE/#\~/$HOME}"
[[ -f "$KEYSTORE" ]] || { echo "✗ keystore not found: $KEYSTORE" >&2; exit 1; }

base64 -i "$KEYSTORE" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_B64 -R "$REPO"
prop SPENTOWL_UPLOAD_STORE_PASSWORD | gh secret set ANDROID_KEYSTORE_PASSWORD -R "$REPO"
prop SPENTOWL_UPLOAD_KEY_ALIAS | gh secret set ANDROID_KEY_ALIAS -R "$REPO"
prop SPENTOWL_UPLOAD_KEY_PASSWORD | gh secret set ANDROID_KEY_PASSWORD -R "$REPO"

echo "✓ Android signing secrets set on $REPO"
gh secret list -R "$REPO"
