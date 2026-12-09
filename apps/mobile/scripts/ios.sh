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
# SIM=<name or UDID> picks the Simulator (default: the booted one).
# The Debug app needs Metro: `bunx expo start --dev-client --port 8081`.
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=en_US.UTF-8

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
  # Always after a prebuild: the new project must be linked to the Pods.
  (cd ios && pod install)
}

case "${1:-sim}" in
  prepare)
    prepare
    ;;
  sim)
    if [[ "${2:-}" == "--prebuild" || ! -d ios/FinanceTracker.xcworkspace ]]; then
      prepare
    elif ! cmp -s ios/Podfile.lock ios/Pods/Manifest.lock; then
      (cd ios && pod install)
    fi
    SIM="${SIM:-$(xcrun simctl list devices booted | grep -oE '[0-9A-F-]{36}' | head -1)}"
    [[ -z "$SIM" ]] && { echo "Boot a Simulator first (or set SIM=)."; exit 1; }
    # A name ("iPhone 18 Pro") → its UDID: `-destination id=` takes only a
    # UDID and otherwise falls back to "My Mac", which this app can't run on.
    if [[ ! "$SIM" =~ ^[0-9A-F-]{36}$ ]]; then
      NAME="$SIM"
      SIM=$(xcrun simctl list devices available | grep -F "    $NAME (" | grep -oE '[0-9A-F-]{36}' | head -1)
      [[ -z "$SIM" ]] && { echo "No Simulator named \"$NAME\"."; exit 1; }
    fi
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
    xcrun simctl openurl "$SIM" "financetracker://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
    echo "Installed $APP"
    ;;
  *)
    echo "usage: scripts/ios.sh prepare | sim [--prebuild]"
    exit 1
    ;;
esac
