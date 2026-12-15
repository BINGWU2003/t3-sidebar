#!/usr/bin/env bash
set -euo pipefail
version=$(jq -r .version package.json)
preview=$(jq -r .preview package.json)
tag="v$version"
file="t3-sidebar-$version.vsix"
(cd target-installer && sha256sum -c "$file.sha256")
notes=$(mktemp)
awk -v header="## $version" '/^## / {show=($0==header);next} show' CHANGELOG.md > "$notes"
grep -q '^### ' "$notes"
printf '\n[独立回归评审](%s) · [Linux、Windows、UI 和原生撤销验证通过](%s/%s/actions/runs/%s)\n' "$REVIEW_URL" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID" >> "$notes"
if git show-ref --verify --quiet "refs/tags/$tag"; then
  [[ $(git cat-file -t "$tag") == tag && $(git rev-parse "$tag^{commit}") == "$GITHUB_SHA" ]]
else
  git -c user.name=github-actions -c user.email=41898282+github-actions[bot]@users.noreply.github.com tag -a "$tag" "$GITHUB_SHA" -m "T3 Sidebar $tag"
  git push origin "refs/tags/$tag"
fi
if ! gh release view "$tag" >/dev/null 2>&1; then
  gh release create "$tag" --verify-tag --draft --prerelease="$preview" --title "T3 Sidebar $tag" --notes-file "$notes"
fi
metadata=$(gh release view "$tag" --json isDraft,isPrerelease,assets)
[[ $(jq -r .isPrerelease <<< "$metadata") == "$preview" ]]
for asset in "$file" "$file.sha256"; do
  if ! jq -e --arg name "$asset" 'any(.assets[]; .name==$name)' <<< "$metadata" >/dev/null; then
    [[ $(jq -r .isDraft <<< "$metadata") == true ]]
    gh release upload "$tag" "target-installer/$asset"
  fi
done
dest=$(mktemp -d)
gh release download "$tag" -D "$dest" -p "$file" -p "$file.sha256"
cmp "$dest/$file" "target-installer/$file"
cmp "$dest/$file.sha256" "target-installer/$file.sha256"
if [[ $(jq -r .isDraft <<< "$metadata") == true ]]; then
  gh release edit "$tag" --draft=false
fi
