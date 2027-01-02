# AI Coding Best Practices

Practical notes on building software with AI. A technique is listed as a best practice only after it has been run and verified.

README files are in English. Articles and notes are in Chinese.

## Practices

### AI collaboration (`ai-workflow`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Have AI read the Next.js docs bundled with your project](practices/ai-workflow/nextjs-agent-docs.md) | AI writes outdated or non-existent APIs | [Experiment log](experiments/ai-workflow/2026-12-24-nextjs-agent-docs/README.md) | 2026-12-24 |
| [Claude Code hooks: protect files, check before stopping](practices/ai-workflow/claude-code-hooks.md) | AI edits files it should not touch, or says "done" while checks fail | [Runnable example](experiments/ai-workflow/2026-12-29-claude-code-hooks/README.md) | 2026-12-29 |
| [Mutation testing: check whether AI-written tests work](practices/ai-workflow/mutation-testing.md) | Tests pass with 100% coverage, yet deleting a business rule goes unnoticed | [Runnable example](experiments/ai-workflow/2027-01-02-mutation-testing/README.md) | 2027-01-02 |

### Building AI apps (`ai-apps`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Structured output: check the stop reason before parsing JSON](practices/ai-apps/structured-output-stop-reason.md) | Invalid model output ends up in business data | [Runnable example](experiments/ai-apps/2026-12-25-structured-output-stop-reason/README.md) | 2026-12-25 |
| [LangGraph: decide how state merges and how loops stop](practices/ai-apps/langgraph-state-and-flow.md) | Results are silently lost, or rejected content is still published | [Runnable example](experiments/ai-apps/2026-12-25-langgraph-state-and-flow/README.md) | 2026-12-25 |
| [LangGraph: run approved actions once, exactly as approved](practices/ai-apps/langgraph-human-approval.md) | Approval gets bypassed, or an action repeats after a crash | [Runnable example](experiments/ai-apps/2026-12-25-langgraph-human-approval/README.md) | 2026-12-25 |
| [LangGraph: handle tool errors and cap the loop](practices/ai-apps/langgraph-tool-errors.md) | Tool errors leak internals, retries duplicate writes, or a loop has no clear limit | [Runnable example](experiments/ai-apps/2026-12-26-langgraph-tool-errors/README.md) | 2026-12-26 |
| [deepagents: set tools, approval and limits for every subagent](practices/ai-apps/deepagents-subagents.md) | Subagents bypass approval, file rules or call limits set on the main agent | [Runnable example](experiments/ai-apps/2026-12-26-deepagents-subagents/README.md) | 2026-12-26 |
| [LangGraph: evaluate results over repeated runs](practices/ai-apps/langgraph-evals.md) | Evals pass while the agent lies about its actions, or takes ones it should not | [Runnable example](experiments/ai-apps/2026-12-27-langgraph-evals/README.md) | 2026-12-27 |
| [Streaming: stop generating when the user leaves](practices/ai-apps/streaming-cancellation.md) | The model keeps writing after the user leaves, or half an answer looks complete | [Runnable example](experiments/ai-apps/2026-12-27-streaming-cancellation/README.md) | 2026-12-27 |
| [Bulk requests: limit concurrency, pause together, resume](practices/ai-apps/bulk-requests.md) | One failure loses every result, or a rerun pays for finished work again | [Runnable example](experiments/ai-apps/2026-12-28-bulk-requests/README.md) | 2026-12-28 |
| [MCP servers: contain paths, protect stdout, limit output](practices/ai-apps/mcp-server-boundaries.md) | A tool reads files outside its folder, floods the model with text, or hangs because of a debug print | [Runnable example](experiments/ai-apps/2026-12-29-mcp-server-boundaries/README.md) | 2026-12-29 |
| [RAG permissions: filter in the database, then check for missing results](practices/ai-apps/rag-permission-filter.md) | Users find documents they may not read, or get "nothing found" when readable ones exist | [Runnable example](experiments/ai-apps/2026-12-30-rag-permission-filter/README.md) | 2026-12-30 |
| [Prompt caching: keep the prefix identical, mark the shared part](practices/ai-apps/prompt-caching.md) | Caching is on, but a small change silently makes every request cost more | [Runnable example](experiments/ai-apps/2027-01-01-prompt-caching/README.md) | 2027-01-01 |

### Next.js (`nextjs`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Caching: show users their own changes right away](practices/nextjs/use-cache-invalidation.md) | A change is saved, but the page still shows the old content | [Runnable example](experiments/nextjs/2026-12-28-use-cache-invalidation/README.md) | 2026-12-28 |
| [Forms: keep the input when saving fails, save only once](practices/nextjs/form-submit.md) | An error wipes the form, or a retry saves the same thing twice | [Runnable example](experiments/nextjs/2026-12-30-form-submit/README.md) | 2026-12-30 |

### React (`react`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Streaming chat: render only what changed](practices/react/streaming-chat-render.md) | Long conversations get slow because every new piece of text redraws all of it | [Runnable example](experiments/react/2026-12-31-streaming-chat-render/README.md) | 2026-12-31 |

### TypeScript (`typescript`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [AI tools: define once, let the compiler find what you missed](practices/typescript/typed-tool-catalog.md) | A tool is added or a field renamed, everything compiles, and the app breaks for users | [Runnable example](experiments/typescript/2027-01-01-typed-tool-catalog/README.md) | 2027-01-01 |

### Node.js (`node`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Request context: know whose request spent the tokens](practices/node/request-context.md) | Logs blame the wrong user, or a streamed answer's usage is recorded as 0 | [Runnable example](experiments/node/2027-01-02-request-context/README.md) | 2027-01-02 |

### Security (`security`)

| Practice | Problem it solves | Evidence | Verified |
|---|---|---|---|
| [Server Actions: check ownership, not just input format](practices/security/server-action-auth.md) | Signed-in users can change other people's data | [Runnable example](experiments/security/2026-12-24-server-action-auth/README.md) | 2026-12-24 |
| [URL-fetching tools: allow public websites only](practices/security/fetch-url-ssrf.md) | A page or user tricks the AI into reading your private network or cloud credentials | [Runnable example](experiments/security/2026-12-31-fetch-url-ssrf/README.md) | 2026-12-31 |

## Notes

Background, reasoning and pitfalls: see the [notes index](docs/README.md).

## Technology radar

[Verdicts on new technology](radar.md): use now, try, watch or skip, each with a date and source.

## Getting started

This is a pnpm + Nx monorepo. Each runnable example is its own package. You need pnpm and Node.js 22.19 or later.

```bash
pnpm install            # install dependencies for every example
pnpm check              # build, typecheck and test everything; unchanged work comes from the cache
pnpm check:affected     # check only the examples that differ from main
```

To check one example, run `pnpm nx run-many -t build typecheck test -p <package-name>`.

Optional and experimental: [faster dependency resolution with pnpr](tools/pnpr/README.md).

## Repository layout

```text
README.md                               index, start here
radar.md                                verdicts on new technology
practices/<category>/<topic>.md         what to do: short, ready to apply
docs/<category>/<topic>.md              notes: how it works, why, and pitfalls
experiments/<category>/<date>-<topic>/  proof: code and results; a package.json makes it a package
tools/                                  tools used by this repository
pnpm-workspace.yaml, nx.json            monorepo configuration
```

A topic uses the same category and name in every folder. Add a category only when none of the existing ones fit.
