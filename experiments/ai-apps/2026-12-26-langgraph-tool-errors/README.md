# LangGraph tool errors and limits

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, langchain 1.6.14, @langchain/langgraph 1.8.2, Zod 4.6.7, 2026-12-26.

The agent: a support assistant that lists a customer's orders and creates support tickets. It uses `createAgent` from `langchain`, which runs on LangGraph.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p langgraph-tool-errors
```

No API key is needed. **The model, order service and ticket service are fakes; no real model or API was called.** The agent, middleware and checkpointer (`MemorySaver`) are the real libraries.

## Results: all 13 tests pass

In the main test, the ticket is created but the first three replies are lost. The middleware retries, then the model calls the tool again with different wording. The service is called four times and there is still one ticket.

| Counterexample | What happens |
|---|---|
| Default error handling | **An internal address and password are sent to the model** |
| A timing middleware is the only one added | **A tool error now crashes the run, and leaves a tool call without a result in the thread** |
| `tool_call_id` used as the idempotency key | **Two tickets when the model calls again** |
| Official `modelCallLimitMiddleware` with `runLimit` and a checkpointer | **After the limit is hit once, the thread never reaches the model again** |

The tests were also checked by breaking the code in four ways: the default `recursionLimit`, resetting counters at the end, `tool_call_id` as the key, and the default `retryOn`. Each change made at least one test fail.

## Where to start reading

1. `src/tool-errors.ts`: which errors are retried and what the model is told
2. `src/budget.ts`: limits on model and tool calls
3. `src/tools.ts`: the write tool and its idempotency key
4. `src/agent.ts`: how the parts fit together
5. `src/pitfalls.ts`: the four counterexamples
