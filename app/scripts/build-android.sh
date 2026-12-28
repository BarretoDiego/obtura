#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export CI=1 NODE_ENV=production
npx expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleRelease \
  -PreactNativeArchitectures=arm64-v8a \
  '-Dorg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1536m' \
  --max-workers=4 --console=plain
