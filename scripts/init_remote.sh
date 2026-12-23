#!/bin/sh
# 初始化本地模拟的远程裸仓库，并安装 main 分支保护钩子
set -e
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REMOTE="${1:-$SCRIPT_DIR/../../deepseek-chat-remote.git}"

if [ ! -d "$REMOTE" ]; then
  git init --bare "$REMOTE"
fi
cp "$SCRIPT_DIR/hooks/pre-receive" "$REMOTE/hooks/pre-receive"
chmod +x "$REMOTE/hooks/pre-receive"
echo "远程仓库已就绪：$REMOTE"
echo "保护钩子已安装：$REMOTE/hooks/pre-receive"
