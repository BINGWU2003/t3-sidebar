#!/usr/bin/env bash
set -euo pipefail
repo="repos/$GITHUB_REPOSITORY"
pr=$(gh api "$repo/pulls/$NUMBER")
jq -e --arg repo "$GITHUB_REPOSITORY" '.head.repo.full_name==$repo and .head.ref=="changeset-release/main" and .base.ref=="main" and .user.login=="github-actions[bot]"' <<< "$pr" >/dev/null
sha=$(jq -r .head.sha <<< "$pr")
channel=stable
if jq -e 'any(.labels[]; .name=="prerelease")' <<< "$pr" >/dev/null; then channel=prerelease; fi
version=$(node -p "require('./package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
preview=$(node -p "require('./package.json').preview")
[[ "$preview:$channel" == true:prerelease || "$preview:$channel" == false:stable ]]
# A squash merge may have already deleted the candidate branch.
candidate=$(gh api "$repo/git/commits/$sha")
[[ $(git rev-parse HEAD^{tree}) == $(jq -r .tree.sha <<< "$candidate") ]]
parent=$(jq -er '.parents | select(length==1) | first.sha' <<< "$candidate")
prefix="/release-reviewed $sha $version $channel native-undo OK "
if [[ "$GITHUB_EVENT_NAME" == issue_comment ]]; then
  [[ $(jq -r .state <<< "$pr") == open ]]
  [[ "$parent" == $(git rev-parse origin/main) ]]
  jq -e --arg prefix "$prefix" '.comment.body | startswith($prefix) and (ltrimstr($prefix) | test("[^[:space:]]") and .!="评审摘要")' "$GITHUB_EVENT_PATH" >/dev/null
  gh api "$repo/statuses/$sha" -f state=success -f context=release-review -f description='已确认独立回归评审和原生撤销检查'
else
  jq -e --arg owner "$GITHUB_REPOSITORY_OWNER" --arg commit "$GITHUB_SHA" '.merged_by.login==$owner and .merge_commit_sha==$commit' <<< "$pr" >/dev/null
  [[ "$parent" == $(git rev-parse HEAD^) ]]
  gh api --paginate --slurp "$repo/issues/$NUMBER/comments" | jq -er --arg prefix "$prefix" --arg owner "$GITHUB_REPOSITORY_OWNER" --arg merged "$(jq -r .merged_at <<< "$pr")" '
    [ .[][] | select(.user.login==$owner and .updated_at <= $merged and (.body | startswith($prefix) and (ltrimstr($prefix) | test("[^[:space:]]") and .!="评审摘要"))) ] | last.html_url // error("Missing review")' > "$RUNNER_TEMP/review-url"
fi
