#!/usr/bin/env bash
# Tags the published commit and creates its release on GitHub, unless this version already has one.
# Needs GITHUB_SHA, GH_REPO and GH_TOKEN, which the Deploy workflow sets.
set -euo pipefail

version=$(node -p 'require("./package.json").version')
tag="v$version"

# On a line of its own, so that a failed request stops here instead of looking like a missing release.
released=$(gh release list --limit 1000 --json tagName --jq '.[].tagName')
if grep -Fqx "$tag" <<< "$released"; then
  echo "$tag already has a release."
  exit 0
fi

text=$(node scripts/notes.ts "$version")
gh release create "$tag" --target "$GITHUB_SHA" --title "$tag" --notes "$text"
