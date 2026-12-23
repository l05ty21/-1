#!/bin/sh
# 模拟平台 PR 流程：将远程 head 分支以 --no-ff 方式合并到远程 main
# 用法：bash scripts/pr_merge.sh <head_branch> <pr_number> <title>
set -e
HEAD_BRANCH="${1:?用法: pr_merge.sh <head_branch> <pr_number> <title>}"
PR_NUM="${2:?缺少 PR 编号}"
TITLE="${3:-Pull request}"

REMOTE=$(git remote get-url origin)
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t prmerge)
trap 'rm -rf "$TMP"' EXIT

echo "📦 克隆远程仓库到临时目录：$TMP"
git clone -q "$REMOTE" "$TMP/repo"
cd "$TMP/repo"
git checkout -q main
git fetch -q origin "$HEAD_BRANCH"

echo "🔀 合并 origin/$HEAD_BRANCH → main（Merge pull request #$PR_NUM）"
git merge --no-ff "origin/$HEAD_BRANCH" -m "Merge pull request #$PR_NUM from $HEAD_BRANCH" -m "$TITLE"

echo "🚀 推送 PR 合并提交到 main（由远程钩子校验通过后放行）"
git push origin main

cd - >/dev/null
git fetch -q origin main:main
echo "✅ PR #$PR_NUM 已合并到 main，并已同步本地 main"
