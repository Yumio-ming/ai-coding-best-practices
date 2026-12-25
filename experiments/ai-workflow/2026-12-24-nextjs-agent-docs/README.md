# Built-in AI support in Next.js

Environment: Windows 11, Node.js 22.23.1, Next.js 16.5.3, 2026-12-24.

## Steps

```bash
npx create-next-app@latest demo --yes --skip-git --use-npm
cd demo
ls node_modules/next/dist/docs
echo '# my rules' > AGENTS.md
npx next dev -p 4517
# In another terminal:
curl -s -X POST localhost:4517/_next/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

## Results

- The new project included `AGENTS.md` but not `CLAUDE.md`.
- `node_modules/next/dist/docs/` exists and includes an `llms.txt` index.
- After `AGENTS.md` was reduced to one custom rule, starting `next dev` kept that rule and wrote the managed rules back.
- With no extra packages installed, `/_next/mcp` returned 9 tools, including `get_errors`, `get_logs` and `get_routes`.

## Not verified

- Whether AI makes fewer coding errors after reading the docs.
- How well the `next-dev-loop` skill and `next-devtools-mcp` work in practice.
