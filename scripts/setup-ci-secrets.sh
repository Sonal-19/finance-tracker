#!/usr/bin/env bash
# Fills the Proton Pass vault the GitHub workflows read (docs/ci-cd.md):
#
#   vault "SpentOwl CI"
#     item "Android upload key"  keystore_b64, store_password, key_alias, key_password
#                                (from ~/.gradle/gradle.properties + the .jks it points to)
#
# The Tailscale OAuth client lives in vault "Dev Keys", folder "Tailscale"
# (item "Tailscale taild8dbdb GitHub CI"), next to other tailnets' clients.
#
# Re-running updates the fields in place. Needs `pass-cli login` on this Mac.
# The workflows get a read-only token for this vault only; create it and
# hand it to GitHub with the commands in docs/ci-cd.md.
#
# Usage: bun secrets:ci
set -euo pipefail

VAULT="${PASS_VAULT:-SpentOwl CI}"
PROPS="${GRADLE_PROPS:-$HOME/.gradle/gradle.properties}"

pass-cli info >/dev/null 2>&1 || { echo "✗ Not logged in: run pass-cli login" >&2; exit 1; }

if ! pass-cli vault list | grep -qE ": $VAULT\$"; then
  echo "▸ Creating vault \"$VAULT\""
  pass-cli vault create --name "$VAULT" >/dev/null
fi

# item <title> <field=value>...  creates the note item if needed, then sets
# each field as a hidden custom field.
item() {
  local title="$1"; shift
  if ! pass-cli item view --vault-name "$VAULT" --item-title "$title" >/dev/null 2>&1; then
    pass-cli item create note --vault-name "$VAULT" --title "$title" \
      --note "Read by GitHub Actions (finance-tracker). Fields: see docs/ci-cd.md." >/dev/null
  fi
  local args=()
  for f in "$@"; do args+=(--field "$f"); done
  pass-cli item update --vault-name "$VAULT" --item-title "$title" --field-type hidden "${args[@]}" >/dev/null
  echo "✓ $VAULT / $title"
}

prop() {
  local v
  v=$(grep -E "^$1=" "$PROPS" | head -1 | cut -d= -f2-)
  [[ -n "$v" ]] || { echo "✗ $1 missing from $PROPS" >&2; exit 1; }
  printf '%s' "$v"
}

KEYSTORE="$(prop SPENTOWL_UPLOAD_STORE_FILE)"
KEYSTORE="${KEYSTORE/#\~/$HOME}"
[[ -f "$KEYSTORE" ]] || { echo "✗ keystore not found: $KEYSTORE" >&2; exit 1; }
item "Android upload key" \
  "keystore_b64=$(base64 -i "$KEYSTORE" | tr -d '\n')" \
  "store_password=$(prop SPENTOWL_UPLOAD_STORE_PASSWORD)" \
  "key_alias=$(prop SPENTOWL_UPLOAD_KEY_ALIAS)" \
  "key_password=$(prop SPENTOWL_UPLOAD_KEY_PASSWORD)"
