# T3 VSCode 侧边栏 Agent UI 重构参考

2026-12-15 · 设计提案，尚未实施。现有行为以[架构文档](../t3-vscode-architecture.md)、[功能历史](../feature-history.md)和[上一轮 UI 约定](ui-2026-11.md)为准。

## 仓库与命名

建议保留 `t3-vscode`，从确认过的基线开 `refactor/sidebar-agent-ui` 分支。侧边栏和编辑器已经共享 React Webview、会话数据和宿主通信，可以逐步迁移，也能逐项回退。当前检出的是 `test`，建分支前先确认它是否包含希望保留的改动。

| 目标 | 建议名称 | 仓库策略 |
| --- | --- | --- |
| 改进现有扩展，保留编辑器聊天 | T3 VSCode | 留在现有仓库，按阶段合并 |
| 独立维护、单独发布以侧边栏为主的 T3 客户端 | T3 Sidebar，仓库名 `t3-sidebar` | 保留 Git 历史和许可证，独立管理版本与发布 |

当前 Git 远端是 [BINGWU2003/t3-vscode](https://github.com/BINGWU2003/t3-vscode)，[扩展清单](../../package.json)指向 [busFred/t3-vscode](https://github.com/busFred/t3-vscode)，扩展 ID 为 `hungtienhuang.t3-vscode`。如果只想隔离上游开发，现有远端已经提供了独立的代码地址。公开发布前再确认仓库归属、发布者权限、名称可用性和扩展 ID。若要与原版共存，还要检查命令、视图和配置键冲突。

## UI 源码导读

以下链接跟踪各项目的 main 分支。建议先看 Kilo 的整体布局，再看 Cline 的消息结构。下表列出的协议来自仓库根目录，复用代码前还需核对具体文件及依赖的许可。

| 项目 | 源码入口 | 观察重点 |
| --- | --- | --- |
| Kilo Code · SolidJS · MIT | [ChatView](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/ChatView.tsx) · [MessageList](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/MessageList.tsx) · [PromptInput](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/PromptInput.tsx) | 标题、消息、审批和输入区如何分配有限高度。沿用本项目的 React 实现 |
| Cline · React · Apache-2.0 | [ChatRow](https://github.com/cline/cline/blob/main/apps/vscode/webview-ui/src/components/chat/ChatRow.tsx) · [任务标题](https://github.com/cline/cline/blob/main/apps/vscode/webview-ui/src/components/chat/task-header/TaskHeader.tsx) · [精简示例](https://github.com/cline/cline/blob/main/apps/examples/vscode/src/webview/src/Chat.tsx) | 区分工具执行、结果与用户决策，提取可折叠的摘要 |
| Continue · React · Apache-2.0 | [Chat](https://github.com/continuedev/continue/blob/main/gui/src/pages/gui/Chat.tsx) · [输入组件](https://github.com/continuedev/continue/tree/main/gui/src/components/mainInput) | 引用、附件、模型选择如何与输入文本共存 |
| VS Code 原生 Chat · MIT | [消息渲染](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/browser/widget/chatListRenderer.ts) · [输入区](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/browser/widget/input/chatInputPart.ts) | 字号、行距、焦点和主题色。内部工作台组件无法直接作为扩展 API 使用 |
| Roo Code · React · Apache-2.0 · 已归档 | [聊天组件](https://github.com/RooCodeInc/Roo-Code/tree/main/webview-ui/src/components/chat) | 补充参考模式切换和操作审批 |

## 第一版交互建议

保留 Sessions 列表和现有的点击打开编辑器行为。先为会话增加一个可选的「在侧边栏聊天」入口，在同一侧边栏内切换列表与对话。这样可以验证窄屏体验，同时保留现有用户的工作流。

| 区域 | 建议行为 |
| --- | --- |
| 顶部 | 返回 Sessions、当前会话标题、在编辑器打开。长标题截断，悬停显示全文 |
| 消息流 | 让正文占满可用宽度。连续工具调用显示一行摘要，展开查看详情。失败和待审批项保持可见 |
| 文件变更 | 显示文件名与增删统计，点击沿用 VS Code 原生 Diff。长代码和宽表格仅在内容区横向滚动 |
| 底部 | 输入框随内容增高并设置上限。保留模型和发送或停止操作，低频选项放入更多菜单。切换前后始终能看清当前权限模式 |

沿用 `--vscode-*` 主题变量、现有折叠控件和无边框工具栏。先用 [Sessions 与聊天截图](../screenshots/math-and-sessions.png)、[Diff 截图](../screenshots/response-diff.png)和[引用截图](../screenshots/quotes-and-code.png)对照改动。

## 实施顺序与验收

1. **先验证布局。** 用固定会话数据做 300、360、400 px 三档原型，覆盖长路径、工具执行、等待审批和多行输入。浅色、深色和高对比度下均无页面级横向滚动，键盘能到达所有操作。
2. **接入只读对话。** 从 [App](../../src/webview/App.tsx)、[SidebarView](../../src/webview/components/SidebarView.tsx) 和 [ThreadList](../../src/webview/components/ThreadList.tsx) 接入，复用 [TranscriptView](../../src/webview/components/TranscriptView.tsx)。返回列表后保留筛选和滚动位置，打开编辑器仍指向同一会话。
3. **接入交互。** 检查 [宿主视图](../../src/host/editorProvider.ts)和 [ChatView](../../src/webview/components/ChatView.tsx) 对当前会话的假设。复用 [Composer](../../src/webview/components/Composer.tsx) 和 [PendingRequests](../../src/webview/components/PendingRequests.tsx)。验证同一会话两处打开时草稿不会互相覆盖，消息和审批只提交一次，切换会话后停止按钮作用于正确任务。
4. **回归后再决定默认入口。** 确认新建聊天、Sessions 打开的编辑器标签和新增侧边栏入口都能逐步撤销与重做。分别测试打字、真实系统剪贴板图片、首次及重复引用、编辑器引用。保留现有浏览器检查，并在隔离的真实 VS Code 中运行 `node scripts/verify-edh.mjs --base-dir <isolated-home> --undo-only`。实现时同步更新功能历史，打包前完成独立回归评审。

首轮改动限定在扩展内，沿用现有 T3 服务和通信协议。第一个决策点是窄屏原型能否让用户在不切走代码的情况下读完回复、处理审批并继续追问。
