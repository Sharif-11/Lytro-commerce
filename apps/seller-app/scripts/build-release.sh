#!/usr/bin/env bash
# The seller app's signed release, built on the owner's computer (deploy/README.md, "The seller app's release"). The key
# never leaves it: Gradle reads LYTRO_SELLER_KEY's file, and this script never opens it.
#
#   apps/seller-app/scripts/build-release.sh
#       The release: main's own commit, a clean tree, production's host, Firebase's file and the real key. It leaves
#       lytro-<version>.apk, its .sha256 and latest.json in D:/lytro-release/seller/<version>/ (LYTRO_RELEASE_DIR).
#   apps/seller-app/scripts/build-release.sh --test <folder outside the repo>
#       A trial of the same build: any commit, any key (a throwaway one), push optional, into <folder>/<version>/.
#   apps/seller-app/scripts/build-release.sh --play [--test <folder>]
#       Google Play's bundle (PLAY-RELEASE-PLAN §3): the same commit, version and key, built with LYTRO_CHANNEL=play (money
#       screens status only, no Listener download), as lytro-<version>-play.aab and its .sha256 beside that version's APK.
#       Play holds the same key as the app signing key (decision 7), so Play's copy and the download update each other.
#
# Run it in a worktree kept for releases, at a short path such as D:/lytro-worktrees/seller-release (deploy/README.md):
# it installs that worktree's packages itself, as the path limit below needs.
#
# What it reads, each with this computer's default:
#   LYTRO_SELLER_KEY          the key's .properties (D:/lytro-signing/lytro-seller-release.properties)
#   GOOGLE_SERVICES_JSON      Firebase's file for app.lytro.seller (D:/lytro-signing/google-services.json)
#   LYTRO_TURNSTILE_SITE_KEY  the dashboard's Turnstile site key, public (else GitHub's DASHBOARD_TURNSTILE_SITE_KEY)
#   LYTRO_JAVA_HOME (D:/Android/jdk17), ANDROID_HOME (D:/Android/Sdk), GRADLE_USER_HOME (D:/Android/gradle-home)
#
# Windows' 260-character limit, which every local build here used to fail on. Two parts:
# - Gradle runs a .bat deep inside each native package, such as node_modules/.pnpm/expo-modules-core@58.2.1_react-
#   native@0.88.1_@babel+core@7.29.7_..._react@19.3.0/node_modules/expo-modules-core/android/build/intermediates/cxx/
#   RelWithDebInfo/<id>/logs/arm64-v8a/prefab_command.bat, about 275 characters from D:/lytro-worktrees/<worktree>/,
#   and Windows starts no .bat past 260. pnpm's package folders are cut to 60 characters for this install (a hash ends
#   the longer names), which brings it near 220 from a worktree path of up to 40.
# - CMake names each object file after its source's whole path, so the C++ build's paths reach 400 characters. Windows
#   allows those (LongPathsEnabled, already on here), but the SDK's default CMake 3.22.1 comes with ninja 1.10, which
#   refuses any path past 260. CMake 3.31.6's ninja 1.12 reads them: the build points Gradle at it (local.properties).
# A short drive letter (`subst`) can't do this: pnpm links each package to its real D: path, Node follows those links,
# and Gradle's bundle step then refuses a project on one drive with packages on another.
set -euo pipefail

mode=release
play=no
out_root="${LYTRO_RELEASE_DIR:-D:/lytro-release/seller}"
while [ $# -gt 0 ]; do
  case "$1" in
    --play)
      play=yes
      shift
      ;;
    --test)
      mode=test
      out_root="${2:-}"
      if [ -z "$out_root" ]; then
        echo "Say where the trial build goes: build-release.sh --test <folder outside the repo>" >&2
        exit 2
      fi
      shift 2
      ;;
    *)
      echo "Usage: build-release.sh [--play] [--test <folder>]" >&2
      exit 2
      ;;
  esac
done
if [ "$play" = yes ]; then
  export LYTRO_CHANNEL=play
else
  unset LYTRO_CHANNEL
fi

native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else echo "$1"; fi; }
unix() { if command -v cygpath >/dev/null 2>&1; then cygpath -u "$1"; else echo "$1"; fi; }
fail() {
  echo "Refusing: $*" >&2
  exit 2
}

app="$(cd "$(dirname "$0")/.." && pwd -P)"
repo="$(cd "$app" && git rev-parse --show-toplevel)"
repo="$(cd "$(unix "$repo")" && pwd -P)"

# This computer's tools: its JDK 17 (the shell's JAVA_HOME is Android Studio's newer one) unless LYTRO_JAVA_HOME names
# another, and Gradle's caches on D:, where there is room.
java_home="${LYTRO_JAVA_HOME:-D:/Android/jdk17}"
[ -d "$(unix "$java_home")" ] || fail "no JDK at $java_home (LYTRO_JAVA_HOME)."
export JAVA_HOME="$java_home"
if [ -z "${ANDROID_HOME:-}" ] && [ -d /d/Android/Sdk ]; then export ANDROID_HOME="D:/Android/Sdk"; fi
if [ -z "${GRADLE_USER_HOME:-}" ] && [ -d /d/Android/gradle-home ]; then export GRADLE_USER_HOME="D:/Android/gradle-home"; fi
export LYTRO_SELLER_KEY="${LYTRO_SELLER_KEY:-D:/lytro-signing/lytro-seller-release.properties}"

# The key: Gradle reads it; here only that it's there.
[ -f "$(unix "$LYTRO_SELLER_KEY")" ] || fail "no key at $LYTRO_SELLER_KEY (LYTRO_SELLER_KEY). Make it once with scripts/new-release-key.sh."

# Firebase: without it the app has no push, which a release must have.
firebase="${GOOGLE_SERVICES_JSON:-D:/lytro-signing/google-services.json}"
if [ -f "$(unix "$firebase")" ]; then
  grep -q '"package_name": *"app.lytro.seller"' "$(unix "$firebase")" ||
    fail "$firebase has no Android app app.lytro.seller (Firebase → Project settings → Your apps)."
  GOOGLE_SERVICES_JSON="$(native "$firebase")"
  export GOOGLE_SERVICES_JSON
elif [ "$mode" = release ]; then
  fail "no Firebase file at $firebase (GOOGLE_SERVICES_JSON): a release without it has no push."
else
  echo "No Firebase file: this trial build has no push."
  unset GOOGLE_SERVICES_JSON
fi

# The bot check on code SMS: production asks every code request for a Turnstile token, so the app must draw the widget.
if [ -z "${LYTRO_TURNSTILE_SITE_KEY:-}" ] && command -v gh >/dev/null 2>&1; then
  LYTRO_TURNSTILE_SITE_KEY="$(cd "$repo" && gh variable get DASHBOARD_TURNSTILE_SITE_KEY 2>/dev/null || true)"
fi
if [ -n "${LYTRO_TURNSTILE_SITE_KEY:-}" ]; then
  export LYTRO_TURNSTILE_SITE_KEY
elif [ "$mode" = release ]; then
  fail "no Turnstile site key: set LYTRO_TURNSTILE_SITE_KEY to the dashboard's (gh variable get DASHBOARD_TURNSTILE_SITE_KEY)."
fi

if [ "$mode" = release ]; then
  # Production's own app: the host and downloads app.config.ts defaults to, never the comparison's preview screens.
  for name in LYTRO_APP_HOST LYTRO_DOWNLOAD_URL LYTRO_PREVIEW; do
    [ -z "${!name:-}" ] || fail "$name is set; a release takes production's defaults. Unset it."
  done
  # What's built is exactly main's commit, so the release can be found again from its version.
  # By content: a file only rewritten with other line endings (Turborepo re-adds AGENTS.md's block that way) is no change.
  git -C "$repo" diff --quiet HEAD -- 2>/dev/null && [ -z "$(git -C "$repo" ls-files --others --exclude-standard)" ] ||
    fail "the tree has changes. Build from a clean checkout of main."
  git -C "$repo" fetch --quiet origin main
  [ "$(git -C "$repo" rev-parse HEAD)" = "$(git -C "$repo" rev-parse FETCH_HEAD)" ] ||
    fail "this isn't main's commit ($(git -C "$repo" rev-parse --short FETCH_HEAD)). Check it out first."
else
  case "$(native "$out_root")/" in
    [Dd]:/lytro-release/*) fail "a trial build never goes into D:/lytro-release." ;;
  esac
fi
out_parent="$(realpath -m "$(unix "$out_root")")"
case "$out_parent/" in
  "$repo"/*) fail "$out_root is inside this repo." ;;
esac

# The version, from app.config.ts, its one place.
version="$(sed -n "s/^const APP_VERSION = '\([^']*\)';.*/\1/p" "$app/app.config.ts")"
code="$(sed -n 's/^const APP_VERSION_CODE = \([0-9]*\);.*/\1/p' "$app/app.config.ts")"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "app.config.ts's APP_VERSION ($version) isn't major.minor.patch."
[[ "$code" =~ ^[1-9][0-9]*$ ]] || fail "app.config.ts's APP_VERSION_CODE ($code) isn't a whole number."
out="$out_parent/$version"
if [ "$play" = yes ]; then
  # Play's bundle goes beside that version's APK, once.
  [ ! -e "$out/lytro-$version-play.aab" ] || fail "$(native "$out")/lytro-$version-play.aab exists. Raise the version."
else
  [ ! -e "$out" ] || fail "$(native "$out") exists. A built version is never rebuilt: raise the version in app.config.ts."
fi

# The path limit (above): a worktree path of at most 40 characters, Windows' long paths on, and CMake 3.31.6.
[ "$(native "$repo" | wc -c)" -le 41 ] ||
  fail "$(native "$repo") is too long a path for Windows' limit. Use a worktree such as D:/lytro-worktrees/seller-release."
reg query 'HKLM\SYSTEM\CurrentControlSet\Control\FileSystem' //v LongPathsEnabled 2>/dev/null | grep -q '0x1' ||
  fail "Windows' long paths are off (LongPathsEnabled). Turning them on needs an administrator; see deploy/README.md."
cmake_version=3.31.6
cmake_dir="$(unix "${ANDROID_HOME:?set ANDROID_HOME to the Android SDK}")/cmake/$cmake_version"
if [ ! -f "$cmake_dir/bin/ninja.exe" ] && [ ! -f "$cmake_dir/bin/ninja" ]; then
  echo "Installing the Android SDK's CMake $cmake_version (its ninja reads long paths)"
  "$(unix "$ANDROID_HOME")/cmdline-tools/latest/bin/sdkmanager.bat" --install "cmake;$cmake_version"
fi
echo "Building $version ($code) from $(native "$repo") ($mode)"

cd "$repo"
npm_config_virtual_store_dir_max_length=60 npm_config_confirm_modules_purge=false \
  pnpm install --frozen-lockfile --prefer-offline --ignore-scripts
pnpm exec turbo run build --filter=@lytronix/seller-app^...

cd "$app"
EXPO_NO_GIT_STATUS=1 pnpm exec expo prebuild --platform android --no-install --clean
cd android
printf 'cmake.dir=%s\n' "$(native "$cmake_dir")" > local.properties
if [ "$play" = yes ]; then
  ./gradlew bundleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64 --console=plain
  built="app/build/outputs/bundle/release/app-release.aab"
  [ -f "$built" ] || fail "Gradle made no $built."
  mkdir -p "$out"
  aab="lytro-$version-play.aab"
  cp "$built" "$out/$aab"
  cd "$out"
  sha256="$(sha256sum "$aab" | cut -d' ' -f1)"
  echo "$sha256  $aab" > "$aab.sha256"
  echo
  echo "Built $(native "$out")/$aab ($(wc -c < "$aab" | tr -d ' ') bytes)"
  echo "SHA-256: $sha256"
  echo "Upload it to Play Console's closed testing track (PLAY-RELEASE-PLAN §3.7); it is never put on the downloads bucket."
  exit 0
fi
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a --console=plain

built="app/build/outputs/apk/release/app-release.apk"
[ -f "$built" ] || fail "Gradle made no $built."
mkdir -p "$out"
apk="lytro-$version.apk"
cp "$built" "$out/$apk"
cd "$out"
sha256="$(sha256sum "$apk" | cut -d' ' -f1)"
bytes="$(wc -c < "$apk" | tr -d ' ')"
echo "$sha256  $apk" > "$apk.sha256"
# The listener's shape (packages/validators listenerReleaseOf), so the same check reads both.
printf '{"version":"%s","file":"%s","sha256":"%s","bytes":%s}\n' "$version" "$apk" "$sha256" "$bytes" > latest.json

echo
echo "Built $(native "$out")/$apk ($bytes bytes)"
echo "SHA-256: $sha256"
echo "Upload to the downloads bucket's seller/ folder: $apk first, then latest.json."
