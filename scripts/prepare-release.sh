#!/usr/bin/env bash
set -euo pipefail
branch=changeset-release/main
if ! find .changeset -maxdepth 1 -name '*.md' ! -name README.md | grep -q .; then
  exit 0
fi
gh label create prerelease --color B78AFF --force
pr=$(gh pr list --head "$branch" --base main --json number,isCrossRepository --jq '[.[]|select(.isCrossRepository==false)][0].number // empty')
export PREVIEW=false
if [[ -n "$pr" ]]; then
  PREVIEW=$(gh pr view "$pr" --json labels --jq 'any(.labels[]; .name=="prerelease")')
fi
node scripts/changesets.mjs version
pnpm exec oxfmt --write package.json
version=$(node -p "require('./package.json').version")
channel=stable
if [[ "$PREVIEW" == true ]]; then channel=prerelease; fi
title="chore(release): 发布 v$version ($channel)"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add package.json CHANGELOG.md .changeset
if [[ -n "$pr" ]] && git rev-parse --verify -q "origin/$branch" >/dev/null && git diff --cached --quiet "origin/$branch" && [[ $(git rev-parse "origin/$branch^") == $(git rev-parse HEAD) ]]; then
  # Recover from an interrupted PR description update without invalidating review.
  sha=$(git rev-parse "origin/$branch")
else
  git commit -m "$title"
  git push --force-with-lease origin "HEAD:refs/heads/$branch"
  sha=$(git rev-parse HEAD)
  gh api "repos/$GITHUB_REPOSITORY/statuses/$sha" -f state=pending -f context=release-review -f description='等待独立回归评审'
fi
body=$(mktemp)
{
  sed -n '/^## /,$p' CHANGELOG.md | awk '/^## / && ++n==2 {exit} {print}'
  echo
  echo "切换预览渠道请添加或移除 prerelease 标签，等待版本更新。"
  echo "独立评审通过后，由仓库所有者评论以下命令并附上评审摘要，再由所有者合并。"
  echo
  echo "\`/release-reviewed $sha $version $channel native-undo OK 评审摘要\`"
} > "$body"
if [[ -z "$pr" ]]; then
  gh pr create --base main --head "$branch" --title "$title" --body-file "$body"
else
  gh pr edit "$pr" --title "$title" --body-file "$body"
fi
