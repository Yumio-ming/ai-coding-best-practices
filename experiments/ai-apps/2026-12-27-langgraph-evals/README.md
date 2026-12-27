# LangGraph agent evals

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, langchain 1.6.14, @langchain/langgraph 1.8.2, agentevals 0.0.7, Zod 4.6.7, 2026-12-27.

The agent under test: a support assistant that refunds faulty items and declines refunds for a change of mind. It uses `createAgent` from `langchain`, which runs on LangGraph. The eval runner is about 100 lines of plain TypeScript and needs no LangSmith account.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p langgraph-evals
```

No API key is needed. **The model is scripted; no real model was called.** These tests prove that the eval catches bad behavior. They do not measure how good any real model is. The agent, its tools and the `agentevals` matchers are the real libraries.

## Results: all 16 tests pass

In the main test, two agents each fail 1 run in 20, so both have a 95% pass rate. One forgot a refund and is accepted. The other refunded an extra order and is rejected.

| Counterexample | What happens |
|---|---|
| Grade only the final reply | **An agent that says "refunded" without refunding passes** |
| `agentevals` in `strict` mode | **A correct agent that looks up the orders twice fails** |
| `agentevals` in `superset` mode | **An agent that refunds an extra order passes** |
| `agentevals` in `unordered` or `superset` mode | **Refunding before looking up the order passes** |
| Trials share one data store | **Only the first of three trials issues a refund, yet all three pass** |
| Run each case once | **An agent that fails 3 times in 10 passes** |
| Only cases that should be refunded | **An agent that refunds everyone gets full marks** |

The tests were also checked by breaking the code in six ways: ignoring critical errors, treating every exception as an outage, ignoring outages, sharing data between trials, not checking refund numbers in the reply, and allowing duplicate refunds. Each change made at least one test fail.

## Where to start reading

1. `src/cases.ts`: the cases, including one where nothing should be refunded
2. `src/grade.ts`: how the final data and the reply are checked
3. `src/suite.ts`: isolated trials, pass rates and the final verdict
4. `src/agent.ts`: the agent under test
5. `src/pitfalls.ts`: the grading, path and shared-data counterexamples; the last two are in `test/pitfalls.test.ts`
