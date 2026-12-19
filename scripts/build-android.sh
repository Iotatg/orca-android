#!/usr/bin/env bash
# Reproducible Android release build for Orca mobile (Expo SDK 58 / RN 0.88.1).
#
# Verified on Ubuntu 22.04 with:
#   JDK 17 (Temurin), Android SDK platform 37 / build-tools 37.0.0,
#   NDK 27.1.12297006, CMake 3.22.1, Node 22, pnpm 12.
#
# Usage:
#   ANDROID_HOME=/opt/android-sdk ./scripts/build-android.sh [arm64-v8a]
#
# Output: mobile/android/app/build/outputs/apk/release/app-release.apk
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ABI="${1:-arm64-v8a}"
MOBILE="$ROOT/mobile"

: "${ANDROID_HOME:?set ANDROID_HOME to your Android SDK path}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

# --- 1. JS dependencies -------------------------------------------------------
cd "$MOBILE"
pnpm install --frozen-lockfile

# --- 2. Generate the native project (android/ is not committed) ---------------
npx expo prebuild --platform android --no-install

# --- 3. Memory guards ---------------------------------------------------------
# A full RN 0.88 build peaks well above 8 GB with default settings: Gradle daemon,
# Kotlin daemons, Metro/node and parallel clang all compete. These caps keep the
# build inside an 8 GB container. Raise them if you have more RAM.
GRADLE_PROPS="$MOBILE/android/gradle.properties"
python3 - "$GRADLE_PROPS" <<'PY'
import sys
p = sys.argv[1]
overrides = {
    'org.gradle.jvmargs': '-Xmx2g -XX:MaxMetaspaceSize=1024m',
    'org.gradle.workers.max': '2',
    'org.gradle.parallel': 'false',
    'kotlin.daemon.jvmargs': '-Xmx1024m',
    'kotlin.compiler.execution.strategy': 'in-process',
}
out, seen = [], set()
for line in open(p).read().splitlines():
    key = line.split('=')[0].strip()
    if key in overrides and not line.lstrip().startswith('#'):
        line = f'{key}={overrides[key]}'
        seen.add(key)
    out.append(line)
for key, value in overrides.items():
    if key not in seen:
        out.append(f'{key}={value}')
open(p, 'w').write('\n'.join(out) + '\n')
PY

# Cap ninja so clang does not spawn one job per host core.
NINJA_DIR="$(ls -d "$ANDROID_HOME"/cmake/*/bin | head -1)"
if [ -x "$NINJA_DIR/ninja" ] && [ ! -f "$NINJA_DIR/ninja.real" ]; then
  mv "$NINJA_DIR/ninja" "$NINJA_DIR/ninja.real"
  cat > "$NINJA_DIR/ninja" <<EOF
#!/bin/sh
set -e
out=""
skip=0
for a in "\$@"; do
  if [ "\$skip" = "1" ]; then skip=0; continue; fi
  case "\$a" in
    -j) skip=1 ;;
    -j*) ;;
    *) out="\$out \"\$a\"" ;;
  esac
done
eval exec $NINJA_DIR/ninja.real -j 2 \$out
EOF
  chmod +x "$NINJA_DIR/ninja"
fi

# --- 4. Release signing -------------------------------------------------------
# plugins/android-release-signing.js reads these at build time. Without them the
# APK is signed with Expo's public debug key.
export ORCA_ANDROID_KEYSTORE_PATH="${ORCA_ANDROID_KEYSTORE_PATH:-$ROOT/signing/orca-release.keystore}"
export ORCA_ANDROID_KEYSTORE_PASSWORD="${ORCA_ANDROID_KEYSTORE_PASSWORD:-orca123456}"
export ORCA_ANDROID_KEY_ALIAS="${ORCA_ANDROID_KEY_ALIAS:-orca}"
export ORCA_ANDROID_KEY_PASSWORD="${ORCA_ANDROID_KEY_PASSWORD:-orca123456}"

# --- 5. Build -----------------------------------------------------------------
cd "$MOBILE/android"
echo "sdk.dir=$ANDROID_HOME" > local.properties

export NODE_OPTIONS=--max-old-space-size=3072
export CMAKE_BUILD_PARALLEL_LEVEL=2
# Metro spawns one worker per host core by default; cap it so the JS bundle fits in 8 GB.
export ORCA_METRO_WORKERS="${ORCA_METRO_WORKERS:-2}"

./gradlew :app:assembleRelease -PreactNativeArchitectures="$ABI" --console=plain

echo
echo "APK: $MOBILE/android/app/build/outputs/apk/release/app-release.apk"
