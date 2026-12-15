# T3 Sidebar 侧边栏 Agent UI 设计

2026-12-15 · 核心交互已实现，原生剪贴板验收待完成。对应 [T3 Sidebar 重构方案](sidebar-refactor.md)。当前实现见[架构文档](../t3-vscode-architecture.md)、[功能历史](../feature-history.md)和[上一轮 UI 约定](ui-2026-11.md)。

## 默认工作流

[T3 Sidebar](https://github.com/BINGWU2003/t3-sidebar) 是独立扩展。用户从 Sessions 单击会话，在同一侧边栏读回复、处理审批、继续追问。编辑器保持可见，需要更多空间时选择「在编辑器打开」。

| 用户操作 | 预期结果 |
| --- | --- |
| 首次打开工作区 | 显示 Sessions。项目范围、多根工作区和远程环境筛选沿用现有规则 |
| 再次打开 | 恢复该工作区上次停留的列表或聊天。临时断线保留页面，确认会话失效或不再可访问后回到列表 |
| 单击会话或新建聊天 | 同栏切到对话。新建时沿用现有项目、工作树和环境选择流程 |
| 返回 Sessions | 恢复搜索词、筛选、展开分组、滚动位置与键盘焦点。未发草稿可恢复，运行中的任务继续执行 |
| 在编辑器打开 | 打开或定位到同一会话的编辑器标签。保留原处阅读位置，编辑权按下文规则处理 |
| 移到右侧 | 通过 VS Code 原生布局移动整个视图。新版只提供同栏聊天和编辑器聊天，移除独立的辅助侧边栏聊天入口 |

Sessions、会话头部、消息流、输入区和编辑器聊天统一使用 React 组件和 VS Code 主题。保留工作树、用量、定时任务和设置的现有能力，首轮仅做必要布局和导航适配。

## 窄屏布局

| 区域 | 常驻信息 | 空间不足时 |
| --- | --- | --- |
| Sessions | 新建、搜索、会话标题、运行中或等待处理状态 | 标题截断，保留状态和操作入口。分组、筛选和上下文菜单仍可键盘访问 |
| 会话顶部 | 返回 Sessions、当前标题、在编辑器打开 | 标题单行省略，悬停和辅助技术可读全文。其余会话操作进入菜单 |
| 消息流 | 正文占满可用宽度，连续成功工具调用合并为可展开摘要 | 错误、待审批项和需要用户回答的问题保持可见。展开后可以检查执行详情，仍可引用折叠内容 |
| 文件变更 | 文件名、增删统计和原生 Diff 入口 | 长路径保留文件名并提供完整路径。代码、宽表格和公式在内容块内横向滚动 |
| 待处理请求 | 请求内容、风险提示和允许的操作 | 长内容局部滚动，按钮可换行。只读方显示「在此继续」 |
| 输入区 | 文字、引用、附件、模型、权限、发送或停止 | 随内容增高至上限后内部滚动，保留手动调高与重置。模型名可截断，权限始终可辨，低频选项进入更多菜单 |

沿用 `--vscode-*` 变量、现有折叠控件和无边框工具栏。窄屏和宽屏使用同一套消息语义。字体、主题、容器宽度变化时保留选区、草稿和滚动锚点。对照[会话与公式](../screenshots/math-and-sessions.png)、[文件变更](../screenshots/response-diff.png)和[引用](../screenshots/quotes-and-code.png)检查既有能力。

## 双开与接管

同一窗口中，同一环境的同一会话只有一个可编辑视图。打开第二个视图默认阅读，切换焦点不转移编辑权。不同会话可以分别编辑。

| 情形 | 交互规则 |
| --- | --- |
| 另一处正在编辑 | 显示当前编辑位置和「在此继续」。允许阅读、复制、查看 Diff。禁止发送、审批、停止和修改队列 |
| 点击「在此继续」 | 等待附件处理，转移文字、引用、附件、光标和选区。接收成功后原处只读。失败时明确提示，原处仍可编辑，支持重试 |
| 接管完成 | 以转入的草稿为新撤销起点。接管后第一次输入再撤销，应恰好回到转入内容。浏览器撤销历史不跨视图传递 |
| 从编辑器右键引用代码 | 优先最近使用的聊天。若最近的是只读视图，定位到同会话可编辑方。没有明确目标则在侧边栏新建草稿。待输入框恢复后按光标插入一次，不自动发送或接管 |
| 切换会话时收到旧事件 | 旧请求不得插入新会话、停止新任务或覆盖新草稿。审批结果和运行状态同步给两处 |

默认不占用原版 Ctrl+K 或 Alt+K，用户可自行绑定引用命令。宿主侧的授权、去重和恢复流程见[接管与失败恢复](sidebar-refactor.md#接管与失败恢复)。

## UI 源码导读

以下链接跟踪各项目的 main 分支。建议先看 Kilo 的整体布局，再看 Cline 的消息结构。下表列出的协议来自仓库根目录，复用代码前还需核对具体文件及依赖的许可。

| 项目 | 源码入口 | 观察重点 |
| --- | --- | --- |
| Kilo Code · SolidJS · MIT | [ChatView](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/ChatView.tsx) · [MessageList](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/MessageList.tsx) · [PromptInput](https://github.com/Kilo-Org/kilocode/blob/main/packages/kilo-vscode/webview-ui/src/components/chat/PromptInput.tsx) | 标题、消息、审批和输入区如何分配有限高度。沿用本项目的 React 实现 |
| Cline · React · Apache-2.0 | [ChatRow](https://github.com/cline/cline/blob/main/apps/vscode/webview-ui/src/components/chat/ChatRow.tsx) · [任务标题](https://github.com/cline/cline/blob/main/apps/vscode/webview-ui/src/components/chat/task-header/TaskHeader.tsx) · [精简示例](https://github.com/cline/cline/blob/main/apps/examples/vscode/src/webview/src/Chat.tsx) | 区分工具执行、结果与用户决策，提取可折叠的摘要 |
| Continue · React · Apache-2.0 | [Chat](https://github.com/continuedev/continue/blob/main/gui/src/pages/gui/Chat.tsx) · [输入组件](https://github.com/continuedev/continue/tree/main/gui/src/components/mainInput) | 引用、附件、模型选择如何与输入文本共存 |
| VS Code 原生 Chat · MIT | [消息渲染](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/browser/widget/chatListRenderer.ts) · [输入区](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/chat/browser/widget/input/chatInputPart.ts) | 字号、行距、焦点和主题色。内部工作台组件无法直接作为扩展 API 使用 |
| Roo Code · React · Apache-2.0 · 已归档 | [聊天组件](https://github.com/RooCodeInc/Roo-Code/tree/main/webview-ui/src/components/chat) | 补充参考模式切换和操作审批 |

## 接入顺序

1. **固定数据原型**　先验证用户能否在 300 px 宽度下不切走代码，读完回复、处理审批并继续追问。再对照 360、400 px 与宽编辑器。
2. **只读聊天**　在 [App](../../src/webview/App.tsx)、[SidebarView](../../src/webview/components/SidebarView.tsx) 和 [ThreadList](../../src/webview/components/ThreadList.tsx) 接入同栏导航，复用 [TranscriptView](../../src/webview/components/TranscriptView.tsx)。拆开列表选中和当前聊天绑定，避免重复挂载会话选择器。
3. **交互与接管**　由[宿主视图](../../src/host/editorProvider.ts)协调焦点和编辑权，复用 [ChatView](../../src/webview/components/ChatView.tsx)、[Composer](../../src/webview/components/Composer.tsx) 和 [PendingRequests](../../src/webview/components/PendingRequests.tsx)。以下矩阵通过后，将同栏聊天设为默认入口。

## 验收矩阵

| 场景 | 必须观察到的结果 |
| --- | --- |
| 300、360、400 px × 浅色、深色、高对比度 | 九种组合无页面级横向滚动，键盘可达全部操作，焦点可见。长标题、长路径、宽表格、多行输入和审批并存时仍能操作 |
| 列表 → 聊天 → 返回 → 重载 | 搜索和滚动位置恢复，工作区之间不串会话。重连不会丢草稿，已删除会话回到列表 |
| 流式回复、工具失败、插入图片和 Diff | 无消息重叠，向上阅读不被拉到底部。回到底部恢复跟随。失败与审批不会被折叠隐藏 |
| 双开、双击、接管途中断线或关闭目标 | 同一操作只提交一次。失败保留原稿和附件。过期视图无法发送、审批或停止新任务 |
| 侧边栏 A 与编辑器 B 同时打开 | 两处可独立编辑。切换焦点、恢复窗口、引用代码和停止任务都命中预期会话 |
| 真实 VS Code 的新聊天编辑器、从 Sessions 打开的编辑器、侧边栏新建和已有会话、双向接管后 | 每个可编辑入口分别验证打字、真实系统剪贴板图片、首次引用、重复引用、编辑器引用。每次 Ctrl+Z 只撤销一步，Ctrl+Y 只重做一步，附件和引用与文本一致 |

浏览器和真实 VS Code 检查均须保留，隔离及打包要求见[重构方案的验收与交付](sidebar-refactor.md#验收与交付)。
