# AI tools: define once, let the compiler find what you missed

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, zod 4.6.7, @anthropic-ai/sdk 1.25.0, 2027-01-01.

Two order tools for Claude. The schema sent to the model, the server code, the UI text and the stored records all derive their types from one catalog.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p typed-tool-catalog
```

No API key or internet access is needed. **The model is a scripted fake; no real model was called.**

## Results: all 17 tests pass

The first three rows copy the source, make one edit and run the real TypeScript compiler.

| Situation | Recommended version | Counterexample |
|---|---|---|
| Add a tool, forget the rest | Compiler names `handlers.ts` and `view.ts` | **Compiles; the model is told "ok" and the UI is blank** |
| Rename an output field | Compiler names both files | **Compiles; the UI shows `$NaN`** |
| Rename an input field | Compiler names both files | Not tested |
| A handler returns a whole database row | Undeclared fields are removed | **An internal note is sent to the model** |
| The model sends invalid input | Not executed; the model gets the reason | **Crashes inside the handler** |
| A stored record has an old format or a removed tool | Shows a short explanation | Not tested |
| Schema for a strict tool | No number ranges; fields with defaults are optional | **`betaZodTool` keeps the ranges and makes those fields required** |

Claude's documentation says strict tools reject number ranges with a 400 error. The tests check the generated schema, not the API's answer.

Extra check, not part of the test suite: 16 protections were removed or weakened one at a time. The first run missed two, so tests were added; the final run caught all 16.

## Where to start reading

1. `src/catalog.ts`: the only place a tool is defined
2. `src/handlers.ts` and `src/view.ts`: what must exist for every tool
3. `src/events.ts`: reading stored records safely
4. `src/tools.ts`: connecting it all to Claude
5. `src/naive.ts`: the counterexample
