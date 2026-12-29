# MCP server: contain paths, protect stdout, limit output

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @modelcontextprotocol/server and client 2.6.0, zod 4.6.7, 2026-12-29.

A read-only MCP server that lets a model search and read a folder of Markdown files over stdio.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p mcp-server-boundaries
```

No API key is needed. The tests start real server processes and connect to them with the official MCP client. **No model was involved, and the server was not tested inside Claude Code.**

## Results: all 17 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| `../docs-private/keys.md`, next to the `docs` folder | Rejected | **Returns the secret: `startsWith` accepts the shared prefix** |
| A link inside `docs` that points outside | Rejected, and skipped by search | **Returns the secret** |
| A misspelled argument, `max_lines` | An error that names the argument | **Silently ignored; the whole 5,000-line file comes back** |
| Reading a large file | About 20,000 characters per page, with the next line number | **More than 400,000 characters at once** |
| An unexpected file system error | The model gets a reference number; details go to stderr | **The model gets the server's absolute path** |
| Code prints to stdout without a newline | The output goes to stderr and the call succeeds | **The tool runs, but the client waits until it times out** |

The tests also cover both protocol generations, a single line longer than the limit, and a clean exit when the client disconnects.

As an extra check, six protections were removed one at a time. At least one test failed each time.

## Try it in Claude Code (not tested)

After building, run this from the repository root, with absolute paths in place of the placeholders:

```bash
claude mcp add docs -- node <path-to-this-folder>/dist/main.js <path-to-your-docs>
```

## Where to start reading

1. `src/docs.ts`: which files may be read, checked twice
2. `src/server.ts`: the two tools, their arguments and paging
3. `src/tool-result.ts`: which errors the model may see
4. `src/serve.ts`: how stdout is kept for the protocol
5. `src/pitfalls.ts`: the counterexamples
