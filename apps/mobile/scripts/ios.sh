#!/usr/bin/env bash
# The iPhone app's native project, the fast way (measured on this Mac):
#
#   bun ios:prepare        prebuild + pod install, keeping Pods/ (≈30 s)
#   bun ios:sim            build Debug, install on the booted Simulator and
#                          open it on Metro (≈25 s when only sources changed)
#   bun ios:sim --prebuild prepare first (after app.json, plugins/, a
#                          targets/*/expo-target.config.js, files added or
#                          removed in targets/, or a native package changed)
#
# Why prebuild always recreates ios/: in this Expo CLI cleaning is the
# default (`--no-clean` is the opt-out), and `--no-clean` crashes in
# @bacons/apple-targets (it can't re-apply the widget/share targets to an
# existing project: "Cannot read properties of undefined (reading
# 'removeFromProject')"). So ios/ is regenerated, but Pods/ and
# Podfile.lock are moved out and back: `pod install` then only relinks
# them (≈30 s, nothing reinstalled) instead of installing every pod (≈60 s).
# After any prebuild Xcode rebuilds nearly everything (≈4–5 min), so only
# prebuild when the native config changed. Source edits in targets/ and
# modules/ need just the build.
#
#   bun ios:boot           create (if missing) and boot the iPhone 17 Pro
#
# SIM=<name or UDID> picks the Simulator (default: "iPhone 17 Pro", made if
# missing; other apps on this Mac use the iPhone 18 Pro, so keep off it).
# The Debug app needs Metro on this app's own port, 8300 (other Expo apps
# take Expo's default 8081): `bunx expo start --dev-client --port 8300`.
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8
# CocoaPods and autolinking call `node`; a non-login shell may not have it.
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  export NVM_DIR="$HOME/.nvm"
  . "$NVM_DIR/nvm.sh"
fi
METRO_PORT=8300
SIM_NAME="iPhone 17 Pro"

# The UDID of $SIM (a name or a UDID; default $SIM_NAME), making a Simulator
# of that name on the newest iOS runtime when none exists, and booting it.
boot() {
  local want="${SIM:-$SIM_NAME}" udid
  if [[ "$want" =~ ^[0-9A-F-]{36}$ ]]; then
    udid="$want"
  else
    udid=$(xcrun simctl list devices available | grep -F "    $want (" | grep -oE '[0-9A-F-]{36}' | head -1 || true)
    if [[ -z "$udid" ]]; then
      local type runtime
      type=$(xcrun simctl list devicetypes | grep -F "$want (" | grep -oE 'com\.apple\.CoreSimulator\.SimDeviceType\.[A-Za-z0-9-]+' | head -1 || true)
      runtime=$(xcrun simctl list runtimes available | grep -oE 'com\.apple\.CoreSimulator\.SimRuntime\.iOS-[0-9-]+$' | tail -1 || true)
      [[ -z "$type" || -z "$runtime" ]] && { echo "Can't make a \"$want\" Simulator." >&2; exit 1; }
      udid=$(xcrun simctl create "$want" "$type" "$runtime")
      echo "Made Simulator \"$want\" ($udid)." >&2
    fi
  fi
  xcrun simctl boot "$udid" 2>/dev/null || true
  echo "$udid"
}

# Xcode's script phases run without the shell's PATH, and prebuild writes
# .xcode.env.local with whatever node it ran under (a versioned path that
# breaks on upgrade). Node comes from nvm here: point Xcode at nvm's default.
node_env() {
  [[ -s "$HOME/.nvm/nvm.sh" ]] || return 0
  cat >ios/.xcode.env.local <<'SH'
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh" --no-use
export NODE_BINARY="$(nvm which default)"
SH
}

prepare() {
  local keep
  keep=$(mktemp -d)
  if [[ -d ios/Pods ]]; then
    mv ios/Pods "$keep/"
    [[ -f ios/Podfile.lock ]] && mv ios/Podfile.lock "$keep/"
  fi
  # Put them back even if prebuild fails.
  restore() {
    mkdir -p ios
    [[ -d "$keep/Pods" ]] && mv "$keep/Pods" ios/
    [[ -f "$keep/Podfile.lock" ]] && mv "$keep/Podfile.lock" ios/
    rm -rf "$keep"
  }
  trap restore EXIT
  CI=1 bunx expo prebuild --platform ios --no-install
  restore
  trap - EXIT
  # apple-targets rewrites the targets' asset catalogs without the final
  # newline: put it back so prebuild leaves no diff in git.
  local f
  for f in targets/*/Assets.xcassets/*/Contents.json targets/*/Assets.xcassets/Contents.json; do
    [[ -f "$f" && -n "$(tail -c1 "$f")" ]] && echo >>"$f"
  done
  node_env
  # Always after a prebuild: the new project must be linked to the Pods.
  (cd ios && pod install)
}

case "${1:-sim}" in
  boot)
    boot >/dev/null
    ;;
  prepare)
    prepare
    ;;
  sim)
    if [[ "${2:-}" == "--prebuild" || ! -d ios/FinanceTracker.xcworkspace ]]; then
      prepare
    elif ! cmp -s ios/Podfile.lock ios/Pods/Manifest.lock; then
      (cd ios && pod install)
    fi
    node_env
    # Always a UDID: `-destination id=` takes only a UDID and otherwise
    # falls back to "My Mac", which this app can't run on.
    SIM=$(boot)
    LOG="${TMPDIR:-/tmp}/spentowl-xcodebuild.log"
    echo "Building for $SIM (log: $LOG)…"
    if ! xcodebuild -workspace ios/FinanceTracker.xcworkspace -scheme FinanceTracker \
      -configuration Debug -sdk iphonesimulator -destination "id=$SIM" \
      -allowProvisioningUpdates build >"$LOG" 2>&1; then
      grep -E "error:|\*\* BUILD FAILED" "$LOG" | head -20
      exit 1
    fi
    # A Simulator booted moments ago isn't ready: openurl then times out
    # and the dev client sits on a blank screen. Wait for it first.
    xcrun simctl bootstatus "$SIM" -b >/dev/null
    APP=$(ls -dt ~/Library/Developer/Xcode/DerivedData/FinanceTracker-*/Build/Products/Debug-iphonesimulator/FinanceTracker.app | head -1)
    xcrun simctl install "$SIM" "$APP"
    xcrun simctl openurl "$SIM" "financetracker://expo-development-client/?url=http%3A%2F%2Flocalhost%3A${METRO_PORT}"
    echo "Installed $APP"
    ;;
  *)
    echo "usage: scripts/ios.sh boot | prepare | sim [--prebuild]"
    exit 1
    ;;
esac
