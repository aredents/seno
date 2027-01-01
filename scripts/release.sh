#!/usr/bin/env bash
# Membuat tag dan Release untuk versi baru. Dipakai oleh .github/workflows/ci.yml.
# Butuh: VERSION, SIGNED, GH_TOKEN, GITHUB_SHA, GITHUB_REPOSITORY. Argumen: APK.
set -euo pipefail

BUILT="$1"
TAG="v$VERSION"
APK="seno-$VERSION.apk"
fail() { echo "::error::$1"; exit 1; }

# Versi ini sudah dirilis: tidak ada yang dikerjakan.
if FOUND=$(gh release view "$TAG" --json isDraft,assets --jq "(.isDraft | not) and ([.assets[].name] | index(\"$APK\") != null)" 2>/dev/null); then
  [ "$FOUND" = true ] || fail "Release $TAG is a draft or has no $APK. Delete it, then run this again."
  echo "::notice::$TAG is already released. Raise the version in package.json to publish a new one."
  exit 0
fi

[ "${SIGNED:-}" = true ] || fail "A release needs the SENO_KEYSTORE_BASE64 and SENO_KEYSTORE_PASSWORD secrets."

if TAGGED=$(gh api "repos/$GITHUB_REPOSITORY/commits/$TAG" --jq .sha 2>/dev/null); then
  [ "$TAGGED" = "$GITHUB_SHA" ] || fail "Tag $TAG already points to another commit. Delete the tag or raise the version."
fi

cp "$BUILT" "$APK"

# Kunci harus sama dengan rilis sebelumnya, kalau tidak HP menolak menimpa aplikasi lama.
PREVIOUS=$(gh release list --limit 100 --exclude-drafts --exclude-pre-releases --json tagName --jq '.[].tagName' | sort -V | tail -n 1)
if [ -n "$PREVIOUS" ]; then
  [ "$(printf '%s\n' "$PREVIOUS" "$TAG" | sort -V | tail -n 1)" = "$TAG" ] \
    || fail "Version $VERSION is older than the released $PREVIOUS."
  gh release download "$PREVIOUS" --pattern '*.apk' --dir previous
  APKSIGNER=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -n 1)
  certificate() { "$APKSIGNER" verify --print-certs "$1" | awk '/certificate SHA-256 digest/ { print $NF }' | sort -u; }
  OLD=$(certificate previous/*.apk)
  NEW=$(certificate "$APK")
  [ -n "$OLD" ] && [ "$OLD" = "$NEW" ] || fail "The APK is signed with a different key than $PREVIOUS."
fi

sha256sum "$APK" > "$APK.sha256"
# Catatan tiga bahasa di awal isi rilis, disusul daftar commit dari GitHub.
node "$(dirname "$0")/release-notes.mjs" "$VERSION" > notes.md
gh release create "$TAG" "$APK" "$APK.sha256" --target "$GITHUB_SHA" --title "Seno $VERSION" --notes-file notes.md --generate-notes
