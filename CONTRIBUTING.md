# 贡献指南

基于最新 main 创建分支。功能或修复 PR 执行 `pnpm exec changeset`，选择 t3-sidebar 和 patch（修复）、minor（功能）或 major（不兼容变更）。提交新生成的 `.changeset/*.md`，示例如下。

```md
---
"t3-sidebar": patch
---

修复：恢复会话后保留滚动位置。
```

说明使用一行中文，以「新增：」「修复：」「其他：」之一开头。只改文档、工作流或测试脚本时可省略。更新功能历史，运行 `pnpm check`，涉及界面时再运行 `pnpm test:ui`。测试必须使用隔离 T3 目录。

版本和更新日志由[发版流程](docs/publishing.md)维护。请勿手改版本或把安装包提交到仓库。
