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
jq -e --arg owner "$GITHUB_REPOSITORY_OWNER" --arg commit "$GITHUB_SHA" '.merged == true and .merged_by.login==$owner and .merge_commit_sha==$commit' <<< "$pr" >/dev/null
[[ "$parent" == $(git rev-parse HEAD^) ]]
