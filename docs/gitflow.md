# Gitflow 规范与执行记录

## 1. 分支约定

| 分支 | 用途 | 规则 |
| --- | --- | --- |
| `main` | 稳定发布分支 | **禁止直接修改、提交、推送、删除**；只接受 PR 合并提交（`Merge pull request #N from dev`） |
| `dev` | 集成分支 | 所有 feature 分支基于 dev 创建；feature 完成后 `--no-ff` 合并回 dev；验证通过后推送远程并发起 PR 合并 main |
| `feature/<name>` | 单个任务开发分支 | 一个 task 一个分支；完成后合并 dev 并删除本地分支（远程保留记录） |

## 2. 标准流程（每个任务）

```bash
# 1) 基于最新 dev 新建 feature 分支
git switch dev && git pull origin dev
git switch -c feature/auth

# 2) 开发并提交（Conventional Commits）
git add <files>
git commit -m "feat(auth): 实现注册登录接口与页面"

# 3) 自测通过后合并回 dev
git switch dev
git merge --no-ff feature/auth -m "merge: feature/auth 合并到 dev"
git push origin dev
git push origin feature/auth            # 保留远程分支记录
git branch -d feature/auth

# 4) 功能全部完成后（dev → main）提交 PR 并合并
bash scripts/pr_merge.sh dev 1 "DeepSeek 聊天页面 v1.0 发布"
```

## 3. 远程仓库保护（`pre-receive` 钩子）

远程裸仓库位于 `../deepseek-chat-remote.git`，已配置 `hooks/pre-receive`：

- 任何对 `refs/heads/main` 的**删除**（new SHA 为 0）直接拒绝；
- 任何对 `refs/heads/main` 的**直接提交推送**（非合并提交或提交信息不是 `Merge pull request #N ...`）直接拒绝；
- 仅放行初始创建 main 与 PR 合并提交（分支首父为当前 main，合并提交信息匹配 `Merge pull request #<数字>`）；
- 对已有分支的非快进（force）推送进行拒绝，保证 dev 历史线性可追溯。

> 说明：真实平台（GitHub/Gitee）中的等价配置为：Settings → Branches → 保护 `main`，勾选 “Require a pull request before merging”“Do not allow force pushes”“Restrict deletions”。本地裸仓库钩子实现了完全相同的约束，便于离线考试环境演示 PR 流程。

## 4. PR 合并脚本说明

`scripts/pr_merge.sh <head_branch> <pr_number> <title>` 模拟平台「Create Pull Request → Merge」：

1. 从远程克隆到临时目录；
2. 基于 `origin/main` 创建合并，执行 `git merge --no-ff origin/<head_branch>`，合并信息为 `Merge pull request #<pr_number> from <head_branch>`；
3. 推送至远程 `main`（通过钩子的 PR 校验）；
4. 本地项目 `git fetch origin main:main` 同步 main。

## 5. 实际分支与 PR 记录

见文末由发布流程追加的记录，以及 `git log --graph --all` 输出。

| PR | 来源分支 | 目标 | 说明 |
| --- | --- | --- | --- |
| #1 | dev | main | 第一周周考项目首次发布 |
