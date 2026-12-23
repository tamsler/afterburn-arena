#!/usr/bin/env bash
# Tags the published commit and creates its release on GitHub, unless this version already has one.
# Needs GITHUB_SHA, GH_REPO and GH_TOKEN, which the Deploy workflow sets.
set -euo pipefail

version=$(node -p 'require("./package.json").version')
tag="v$version"

# Each request is on a line of its own, so that a failed one stops here instead of looking like an empty answer.
releases=$(gh release list --limit 1000 --json tagName,isDraft --jq '.[] | "\(.tagName) \(.isDraft)"')
if grep -Fqx "$tag false" <<< "$releases"; then
  echo "$tag already has a release."
  exit 0
fi
if grep -Fqx "$tag true" <<< "$releases"; then
  echo "$tag has a draft release that somebody made by hand. Publish or delete it, then run this job again." >&2
  exit 1
fi

# GitHub would put the release on an existing tag, wherever it points, and it could never be moved again.
tagged=$(git ls-remote origin "refs/tags/$tag" | cut -f 1)
if [[ -n "$tagged" && "$tagged" != "$GITHUB_SHA" ]]; then
  echo "The tag $tag is already on $tagged, not on the published commit $GITHUB_SHA." >&2
  exit 1
fi

text=$(node scripts/notes.ts "$version")
gh release create "$tag" --target "$GITHUB_SHA" --title "$tag" --notes "$text"
