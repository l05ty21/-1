# Gitflow 规范与执行记录

## 远程仓库

- GitHub：<https://github.com/l05ty21/-1>，Git 远程名 `origin`。
- 原本机裸仓库保留为 `offline`，不是线上 PR 的替代品。
- 空仓库首次推送 main 的初始文档提交后，即配置 GitHub main 分支保护：要求 PR、禁止强推、禁止删除、对管理员同样生效。

## 开发流程

所有功能开发均从 dev 创建 feature 分支，在 feature 分支提交并验证，以 `git merge --no-ff feature/<task>` 合并回 dev。main 不接受直接开发提交。

已有任务分支：project-scaffold、auth、session-management、chat-stream、thinking-search-model、testing-docs。feature/testing-docs 接续 Claude 中断前的工作；本次修正与验证均在该分支完成。

集成完成后推送 dev 与任务分支，通过 GitHub 创建 dev → main 的 PR，并使用 merge commit 合并。真实 PR 记录可在仓库 Pull requests 页面查验。

## 离线脚本

`scripts/hooks/pre-receive` 与 `scripts/pr_merge.sh` 仅用于本机裸仓库的离线流程示例；前者校验提交格式，不能替代 GitHub 平台权限控制；后者不能创建真实 GitHub PR。线上发布不运行该模拟脚本。
