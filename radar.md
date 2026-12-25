# 新技术结论

结论分四档：现在用 / 先试试 / 观望 / 不用。

| 日期 | 技术 | 结论 | 理由与代价 | 状态 | 来源 |
|---|---|---|---|---|---|
| 2026-12-25 | Claude Opus 5.6 / Sonnet 5.6 与 `schema_enforcement_failed` | 先试试 | 适合编程和 agent；从 5.5 切换前要先处理新的停止原因，并按迁移清单检查，旧代码可能不兼容 | 停止原因的处理已用假服务验证，未调用真实 API | [更新说明](https://platform.claude.com/docs/en/release-notes/overview) |
| 2026-12-25 | Node.js 12 月安全更新 | 现在用 | Node 26 升到 26.15.1（`JSON.parse` 严重漏洞，捕获异常也没用）；22 和 24 不受该漏洞影响，但另有高危修复，应升到 22.24.0 / 24.24.0 | 未验证 | [JSON.parse 漏洞](https://nodejs.org/en/blog/vulnerability/december-2026-json-parse-vulnerability)、[12 月 9 日安全更新](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) |
| 2026-12-25 | TypeScript 7.1 | 先试试 | 新增供工具使用的编译器 API；升级前先确认 lint、构建插件等依赖是否兼容 | 小项目的类型检查和构建已跑通，新 API 未验证 | [官方公告](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) |
| 2026-12-24 | Next.js 自带文档 + AGENTS.md | 现在用 | 资料与安装版本一致，几乎零成本；要多提交一个受管理的文件 | 机制已验证，效果未对比 | [官方文档](https://nextjs.org/docs/app/guides/ai-agents) |
| 2026-12-24 | Next.js 开发服务器内置 MCP | 先试试 | AI 可直接读运行时错误和日志；仅限 Next.js 16+ 的开发环境 | 端点已验证，未接入 AI 工具 | [官方文档](https://nextjs.org/docs/app/guides/mcp) |
| 2026-12-24 | next-dev-loop skill | 先试试 | 改完后在浏览器里验证；依赖额外的 agent-browser 工具 | 未验证 | [官方文档](https://nextjs.org/docs/app/guides/ai-agents) |
