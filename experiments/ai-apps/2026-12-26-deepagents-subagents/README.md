# deepagents: subagent tools, approval and limits

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, deepagents 1.18.0, langchain 1.6.14, @langchain/langgraph 1.8.2, 2026-12-26.

The agent: a content editor that sends research to a subagent, writes a draft and publishes it after a person approves.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p deepagents-subagents
```

No API key is needed. **The models, web pages and publishing service are fakes; no real model or API was called.** deepagents, its middleware, the virtual filesystem and the checkpointer (`MemorySaver`) are the real libraries.

## Results: all 14 tests pass

In the main test, the researcher reads a page and saves a note. The main agent can use the note, but the page text never reaches its context. Nothing is published until a person approves, and then it is published once.

| Counterexample | What happens |
|---|---|
| Approval added through `middleware` | The main agent pauses, but **the built-in `general-purpose` subagent publishes without approval** |
| A subagent sets its own `interruptOn` | **It replaces the main agent's rules, so publishing needs no approval** |
| A precompiled subagent (`runnable`) | **It inherits no approval rules** |
| A subagent sets its own `permissions` | **It can read `/internal`, which the main agent cannot** |
| A model call limit on the main agent only | The main agent's limit is 3, but **the subagent calls the model 21 times** |

The tests were also checked by removing six protections from `src/agent.ts`, one at a time. Each removal made at least one test fail.

## Where to start reading

1. `src/agent.ts`: the main agent, its two subagents and every limit
2. `src/tools.ts`: one tool that reads untrusted content and one that publishes
3. `src/pitfalls.ts`: the five counterexamples
4. `test/agent.test.ts`: what each protection prevents
