# 让 AI 读项目自带的 Next.js 文档

**解决什么问题**：模型的训练知识落后于你装的版本，容易写出过时或不存在的 Next.js API。

**做法**

1. 使用 Next.js 16.2 及以上版本，文档随包安装在 `node_modules/next/dist/docs/`，与当前版本一致。
2. 16.5 及以上版本运行 `next dev` 时，会在 `AGENTS.md` 里写入一段受管理的规则，要求 AI 先读这些文档。把它提交进仓库；自己的规则写在标记之外。
3. 在 AI 工具里确认 `AGENTS.md` 真的被加载了。没有加载时，在 `CLAUDE.md` 里写一行 `@AGENTS.md`。
4. 审查时要求 AI 说出依据的是哪篇文档，并自己打开核对。

**可复制的提示词**

```text
先在 node_modules/next/dist/docs/llms.txt 里找到与本任务相关的文档并阅读。
给出方案时列出所依据的文档路径；找不到依据的 API 要明确说明，不要猜。
```

**实测结果**：见 [实验记录](../../experiments/ai-workflow/2026-12-24-nextjs-agent-docs/README.md)。已验证文档、规则写入和 MCP 端点存在；尚未对比 AI 的出错率是否下降。

**不适用**：16.1 及更早版本没有自带文档；非 Next.js 项目。

**来源**：[Next.js：AI Coding Agents](https://nextjs.org/docs/app/guides/ai-agents)

**最后验证**：2026-12-24，Next.js 16.5.3
