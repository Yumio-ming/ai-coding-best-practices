# LangGraph human approval

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @langchain/langgraph 1.8.2, Zod 4.6.7, 2026-12-25.

The flow: a model proposes a refund, a team lead approves it, finance also approves amounts over 500, then the refund runs.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p langgraph-human-approval
```

No API key is needed. **The model and the payment service are fakes; no real model or payment API was called.** The graph runs on the real LangGraph library.

## Results: all 12 tests pass

The main test runs each step in a new process. The process ends while waiting for approval, and a later one exits right after the refund succeeds, before the node returns. After resuming, there is still one refund and the status is correct.

| Counterexample | What happens |
|---|---|
| Model call and approval in the same node | **The lead approves 80, but 300 is refunded** |
| `try/catch` around `interrupt()` with a permissive fallback | **The refund runs and nobody was asked** |
| Random idempotency key created in the refund node | **Two refunds after a crash** |
| Resuming without an approval ID | **A double click by the lead also passes the finance approval** |

Resuming with a wrong `thread_id` raises no error either. It returns a default state that looks like a pending request.

`test/file-saver.ts` stores checkpoints in a file so that another process can continue. It is for tests only. The official Postgres and SQLite checkpointers were not tested here.

## Where to start reading

1. `src/graph.ts`: the recommended graph
2. `src/approvals.ts`: reading and submitting an approval
3. `src/pitfalls.ts`: three counterexamples; the fourth is in `test/pitfalls.test.ts`
4. `test/crash.test.ts`: restart and crash recovery
