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

## 跨平台测试

使用 Node.js 24、仓库锁定的 pnpm 和 Git，在项目根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm test:install
pnpm check:all
```

- `pnpm test:install` 下载锁文件中 Playwright 对应的 Chromium。升级 Playwright 后重新安装。离线环境可设置 `CHROMIUM_PATH` 指向可执行文件。Linux 缺少系统库时可运行 `pnpm test:install --with-deps`。
- `pnpm check` 包含格式、静态检查、单测、Vitest 和构建。单测中的选区复制需要 Chromium。只跑单项可用 `pnpm test`、`pnpm test:webview`、`pnpm test:ui`（先构建）。这些命令自动创建并清理临时 T3 目录。Git 和启动命令转义测试会调用 Git、Windows PowerShell 或 POSIX sh。
- 真实环境测试单独运行。先准备专用空目录，使用 `t3 serve --base-dir <隔离目录> --no-browser` 启动服务。`pnpm test:live --base-dir <隔离目录>` 需要可用的低成本模型，默认 GPT-6 Luna，缺失时失败。
- 原生撤销需要安装版 VS Code 和真实剪贴板。可用 `VSCODE_BIN` 指定程序路径。Windows 需要 Windows PowerShell，Linux 需要 Xvfb，macOS 需要 Swift 命令行工具和可用的图形会话。测试期间请勿操作剪贴板。使用同一隔离目录依次运行 `node --import tsx scripts/prepare-rich-fixture.ts --base-dir <隔离目录>`，停止该服务后加 `--seed` 再运行一次，重启服务并执行 `pnpm test:native --base-dir <隔离目录>`。CI 发布验证使用本地模拟提供方。
