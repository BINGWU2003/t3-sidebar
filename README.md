# T3 Sidebar

Chat with [T3 Code](https://github.com/pingdotgg/t3code) agents in the VS Code sidebar. Choose a workspace session, review changes, respond to approvals and keep typing beside your code. Use **Open in editor** for a wider view.

If the same session is open twice, click **Continue here** to move its draft and editing controls. Returning to Sessions keeps the search and scroll position. T3 Sidebar stores its own settings and pairing credentials, so it can coexist with T3 VSCode.

[T3 Sidebar](https://github.com/BINGWU2003/t3-sidebar) by [冰雾 (BINGWU2003)](https://github.com/BINGWU2003). See [Development](docs/development.md) to build and run this development version locally.

## Get started

Use VS Code 1.100 or later. For a development checkout, follow [Build and check](docs/development.md#build-and-check) and [launch with F5](docs/development.md#test-from-vs-code).

1. Install the T3 Code CLI — [installation guide](https://github.com/pingdotgg/t3code/blob/main/docs/user/install.md).
2. Run `t3`, then connect a provider under **Settings → Providers**.
3. In VS Code, open the **T3 Sidebar** view and choose **Retry connection**.

Pairing with the local server is automatic. Running T3 as a [background service](https://github.com/pingdotgg/t3code/blob/main/docs/user/background-service.md) is optional; if connection fails, **Connection details** names the failed stage.

## Documentation

- [User guide](docs/user-guide.md) — setup, settings, workflows and [screenshots](docs/user-guide.md#editor-gallery).
- [Feature history](docs/feature-history.md), [changelog](CHANGELOG.md) — what changed, by version.
- [Development and testing](docs/development.md) — build, debug, verify.
- [Architecture](docs/t3-vscode-architecture.md) and [sidebar refactor plan](docs/plans/sidebar-refactor.md).
- [Publishing](docs/publishing.md) — version policy and release procedure.
- [Support](SUPPORT.md) — reporting bugs.

[MIT licensed](LICENSE). T3-derived code keeps [its upstream notice](vendor/LICENSE.t3code); bundled dependencies keep their own.
