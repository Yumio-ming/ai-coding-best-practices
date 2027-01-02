# Notes

Learning notes, written in Chinese. They explain how things work, why a decision was made and which pitfalls came up. For steps you can apply right away, see the [practices](../README.md#practices).

## AI collaboration (`ai-workflow`)

| Note | What it covers | Updated |
|---|---|---|
| [How Claude Code hooks fail](ai-workflow/claude-code-hooks.md) | Why a broken hook lets everything through, when to let the AI stop, how to detect changes, and how to test hooks with a fake API | 2026-12-29 |
| [Why 100% coverage is not enough](ai-workflow/mutation-testing.md) | What coverage cannot tell you, how mutation testing stays fast, and three ways a perfect score can be false | 2027-01-02 |

## Building AI apps (`ai-apps`)

| Note | What it covers | Updated |
|---|---|---|
| [LangGraph state and flow control](ai-apps/langgraph-state-and-flow.md) | How steps run and merge, why routing styles should not be mixed, and state carried across turns | 2026-12-25 |
| [LangGraph persistence and human approval](ai-apps/langgraph-human-approval.md) | Why nodes rerun on resume, crash recovery, idempotency keys and approval IDs | 2026-12-25 |
| [LangGraph tool errors and limits](ai-apps/langgraph-tool-errors.md) | Errors as prompts, how middleware changes error handling, two kinds of retry, and why the official limit can lock a thread | 2026-12-26 |
| [deepagents subagent boundaries](ai-apps/deepagents-subagents.md) | What subagents inherit, why approval placement matters, and how call counts multiply | 2026-12-26 |
| [LangGraph agent evals](ai-apps/langgraph-evals.md) | What each way of grading misses, how the `agentevals` modes behave, why averages hide serious errors, and how to read pass rates | 2026-12-27 |
| [Cancelling and interrupting streamed answers](ai-apps/streaming-cancellation.md) | Why disconnects do not reach the model by default, how `request.signal` and `cancel()` differ, and why a 200 status does not mean success | 2026-12-27 |
| [Bulk model requests](ai-apps/bulk-requests.md) | Why `Promise.all` loses results, how rate limits refill, why the pause lives in SDK middleware, and why resuming is not exactly-once | 2026-12-28 |
| [MCP server boundaries](ai-apps/mcp-server-boundaries.md) | Why paths are checked twice, why half a line on stdout is worse than a full one, what errors reveal, and why a server may start twice | 2026-12-29 |
| [RAG permission filtering](ai-apps/rag-permission-filter.md) | Why filtering can empty the results, what iterative scans solve, why rules belong in the database, and why small test data hides the problem | 2026-12-30 |
| [Why prompt caching silently fails](ai-apps/prompt-caching.md) | Why caching can cost more than no caching, why automatic caching is not enough, why unchanged content can still miss, and how to detect it | 2027-01-01 |

## Next.js (`nextjs`)

| Note | What it covers | Updated |
|---|---|---|
| [Next.js cache invalidation](nextjs/use-cache-invalidation.md) | Expired versus stale, what a Server Action adds, multiple instances, and why the first tests missed the bug | 2026-12-28 |
| [Form submission](nextjs/form-submit.md) | Why React clears the form on a returned error, why "no response" is not "failed", and what a request key stands for | 2026-12-30 |

## React (`react`)

| Note | What it covers | Updated |
|---|---|---|
| [Why streaming chat gets slow](react/streaming-chat-render.md) | Two separate kinds of wasted work, how `memo` fails both ways, what React Compiler does not fix, and why Markdown cannot always be split | 2026-12-31 |

## TypeScript (`typescript`)

| Note | What it covers | Updated |
|---|---|---|
| [Letting the compiler find missed changes](typescript/typed-tool-catalog.md) | What `as` and `default` switch off, what only runtime checks can catch, how to avoid casts with tool-name unions, and why `z.int()` can break strict tools | 2027-01-01 |

## Node.js (`node`)

| Note | What it covers | Updated |
|---|---|---|
| [Why request context gets lost](node/request-context.md) | Why streaming and batching break it, why some stream styles work by accident, and why permissions should not depend on it | 2027-01-02 |

## Security (`security`)

| Note | What it covers | Updated |
|---|---|---|
| [How URL-fetching tools reach private networks](security/fetch-url-ssrf.md) | What each kind of check misses, why DNS is resolved only once, how address rules differ for IPv4 and IPv6, and why a local proxy can block every site | 2026-12-31 |

## Tooling (`tooling`)

| Note | What it covers | Updated |
|---|---|---|
| [pnpm + Nx monorepo](tooling/pnpm-nx-monorepo.md) | What each tool does, how caching works, and pitfalls from setting up this repository | 2026-12-25 |
