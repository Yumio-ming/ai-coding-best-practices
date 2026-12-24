# Next.js 自带的 AI 支持

环境：Windows 11，Node.js 22.23.1，Next.js 16.5.3，2026-12-24。

## 步骤

```bash
npx create-next-app@latest demo --yes --skip-git --use-npm
cd demo
ls node_modules/next/dist/docs
echo '# my rules' > AGENTS.md
npx next dev -p 4517
# 在另一个终端：
curl -s -X POST localhost:4517/_next/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## 结果

- 新项目生成了 `AGENTS.md`，没有生成 `CLAUDE.md`。
- `node_modules/next/dist/docs/` 存在，含 `llms.txt` 索引。
- 把 `AGENTS.md` 改成只有一行自定义规则后启动 `next dev`：自定义内容保留，受管理的规则被重新写入。
- 不装任何额外的包，`/_next/mcp` 就返回了 9 个工具，包括 `get_errors`、`get_logs`、`get_routes`。

## 没有验证

- AI 读了文档后，代码出错率是否下降。
- `next-dev-loop` skill 和 `next-devtools-mcp` 的实际效果。
