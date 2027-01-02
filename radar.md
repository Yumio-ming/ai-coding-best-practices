# 新技术结论

结论分四档：现在用 / 先试试 / 观望 / 不用。

| 日期 | 技术 | 结论 | 理由与代价 | 状态 | 来源 |
|---|---|---|---|---|---|
| 2027-01-02 | StrykerJS 10.3.0（12-27 发布） | 现在用 | 变异测试工具，用来检查测试能不能发现代码被改坏。新版的类型检查插件支持 TypeScript 7.1，不支持 7.0。代价是慢，只对重要逻辑运行 | 已在本仓库验证，大项目的耗时未验证 | [更新说明](https://github.com/stryker-mutator/stryker-js/releases/tag/v10.3.0)、[官方文档](https://stryker-mutator.io/docs/stryker-js/typescript-checker/) |
| 2026-12-30 | pgvector 1.0.0（12-08 发布） | 先试试 | HNSW 默认开启迭代扫描，带权限或租户过滤的搜索不再轻易返回 0 条；仍有扫描上限。升级前，把按距离过滤的查询改成 materialized CTE，否则可能变慢；不再支持 PostgreSQL 13 和 14 | 新默认值已在本仓库验证，升级过程和速度未验证 | [更新日志](https://github.com/pgvector/pgvector/blob/master/CHANGELOG.md)、[升级说明](https://github.com/pgvector/pgvector#upgrade-notes) |
| 2026-12-29 | MCP TypeScript SDK v2（`@modelcontextprotocol/server`） | 现在用 | 新项目直接用 v2，同时支持新旧两代协议。旧包 `@modelcontextprotocol/sdk`（v1）只承诺维护到 v2 发布后至少 6 个月，最早 2027 年 1 月底就可能停止，用 v1 的项目该安排迁移了 | v2 服务器已在本仓库验证；官方迁移工具未验证 | [SDK 说明](https://github.com/modelcontextprotocol/typescript-sdk)、[迁移指南](https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2) |
| 2026-12-27 | Next.js 12 月安全更新（12-15 发布） | 现在用 | 升到 16.5.2 / 15.5.31 或更高，修复 5 个高危漏洞。其中一个影响流式的 `GET` 接口：`HEAD` 请求可能让内存无限增长。另外，官方不再把绕过 Proxy（middleware）当作漏洞，权限检查要放在数据访问处 | 未复现漏洞；本仓库的例子用的是 16.5.3 | [官方公告](https://nextjs.org/blog/december-2026-security-release) |
| 2026-12-26 | Next.js 17 将移除 webpack（预计 2027 年初） | 先试试 | 没有自定义 webpack 配置的项目，升到 16.5 并去掉 `--webpack` 通常就够；有自定义 loader 或插件的先按迁移指南检查。Next.js 16 LTS 会在 17 发布后继续维护至少 18 个月，不必赶 | 未验证 | [官方公告](https://nextjs.org/blog/deprecating-webpack-support-as-nextjs-moves-to-turbopack) |
| 2026-12-25 | Claude Resumable Messages（beta） | 先试试 | 长回答因 `max_tokens` 或超时中断后，可凭 token 接着生成，不用重来；仍是 beta，每次续写请求都计费，短回答可能拿不到 token | 未验证 | [官方文档](https://platform.claude.com/docs/en/build-with-claude/resumption) |
| 2026-12-25 | pnpm 12 workspace + Nx 24 | 现在用 | 多个例子共用一份 lockfile，没改过的任务直接用缓存；要多维护 `nx.json`，镜像源可能缺少 Nx 的平台原生包 | 已在本仓库验证 | [Nx 文档](https://nx.dev/docs/guides/adopting-nx/adding-to-monorepo) |
| 2026-12-25 | pnpr 0.1.0-alpha.24 | 先试试 | 由服务器解析依赖；仍是 alpha，要登录，服务器没开时安装会失败，许可证为 PolyForm Shield（非开源） | 已在本机验证，未在团队或 CI 中使用 | [官方文档](https://pnpm.io/pnpr/install-acceleration) |
| 2026-12-25 | Claude Opus 5.6 / Sonnet 5.6 与 `schema_enforcement_failed` | 先试试 | 适合编程和 agent；从 5.5 切换前要先处理新的停止原因，并按迁移清单检查，旧代码可能不兼容 | 停止原因的处理已用假服务验证，未调用真实 API | [更新说明](https://platform.claude.com/docs/en/release-notes/overview) |
| 2026-12-25 | Node.js 12 月安全更新 | 现在用 | Node 26 升到 26.15.1（`JSON.parse` 严重漏洞，捕获异常也没用）；22 和 24 不受该漏洞影响，但另有高危修复，应升到 22.24.0 / 24.24.0 | 未验证 | [JSON.parse 漏洞](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)、[12 月 9 日安全更新](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) |
| 2026-12-25 | TypeScript 7.1 | 先试试 | 新增供工具使用的编译器 API；升级前先确认 lint、构建插件等依赖是否兼容 | 小项目的类型检查和构建已跑通，新 API 未验证 | [官方公告](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) |
| 2026-12-24 | Next.js 自带文档 + AGENTS.md | 现在用 | 资料与安装版本一致，几乎零成本；要多提交一个受管理的文件 | 机制已验证，效果未对比 | [官方文档](https://nextjs.org/docs/app/guides/ai-agents) |
| 2026-12-24 | Next.js 开发服务器内置 MCP | 先试试 | AI 可直接读运行时错误和日志；仅限 Next.js 16+ 的开发环境 | 端点已验证，未接入 AI 工具 | [官方文档](https://nextjs.org/docs/app/guides/mcp) |
| 2026-12-24 | next-dev-loop skill | 先试试 | 改完后在浏览器里验证；依赖额外的 agent-browser 工具 | 未验证 | [官方文档](https://nextjs.org/docs/app/guides/ai-agents) |
