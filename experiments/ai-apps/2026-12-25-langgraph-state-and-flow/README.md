# LangGraph state and flow control

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @langchain/langgraph 1.8.2, Zod 4.6.7, 2026-12-25.

The flow: search two sources in parallel, write a draft, review it, then publish, rewrite, or hand off to a person after three drafts.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p langgraph-state-and-flow
```

No API key is needed. **Search, writing and review are fakes; no real model was called.** The graph itself runs on the real LangGraph library.

## Results: all 13 tests pass

The graph and a plain function pass the same three scenarios: both search results are kept, feedback reaches the next draft, and the flow stops after three drafts.

| Counterexample | What happens |
|---|---|
| Parallel nodes write one field without a reducer | `InvalidUpdateError` at run time; build and type checking both pass |
| The same nodes made sequential to silence that error | **No error, but the first result is lost** |
| `Command` routing plus a leftover static edge | **A rejected draft is still published** |
| A loop without its own limit | `GraphRecursionError` after 25 steps, and no result |

With a checkpointer, a second question in the same thread also inherits the first question's findings and draft count. It gets one draft instead of three.

## Where to start reading

1. `src/graph.ts`: the recommended graph
2. `src/plain.ts`: the same flow as a plain function
3. `src/pitfalls.ts`: the four counterexamples
4. `test/thread.test.ts`: state carried over between questions
