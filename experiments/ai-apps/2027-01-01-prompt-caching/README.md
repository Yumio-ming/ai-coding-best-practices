# Prompt caching: keep the prefix identical, mark the shared part

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @anthropic-ai/sdk 1.25.0, 2027-01-01.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p prompt-caching
```

No API key is needed. The tests use the real SDK to send HTTP requests to a local fake server, which applies the caching rules from the official docs. **Token counts are rough estimates and the real Claude API was not called.** The fake server does not model expiry, thinking, `tool_choice` or the 1-hour cache.

## Results: all 15 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| 10-turn chat, with the current time in the prompt | Time goes in each new user message: input costs 18% of the uncached price | **Time in `system`: no hits, 125% of the uncached price** |
| Tools arrive in a different order | Sorted by name: still hits | **Everything is written again** |
| Different one-off questions about the same handbook | Breakpoint after the handbook: later questions hit | **Automatic caching only: the handbook is written again every time** |
| 5 questions at once | 1 write, then 4 reads | **5 writes** |
| Long chat | Append only: the whole previous input is read | **Keeping only the last 5 messages: the conversation is rewritten every turn** |
| 25 extra passages in one turn | Joined into one block: the conversation hits | **25 separate blocks: the conversation is missed, although nothing earlier changed** |

The tests also cover a prompt that is too short to cache, a failed first request, a new conversation reusing the shared part, and a timestamp recalculated in an old message.

The 18% depends on the length of the handbook and the conversation, and on Claude Opus 5.6 prices. It is not a saving to expect in your own app.

## Where to start reading

1. `src/request.ts`: what goes into the shared part, and where the two breakpoints are
2. `src/chat.ts`: changing information goes into the new message, and history is only appended to
3. `src/divergence.ts`: finds the first place where two requests differ; use it in your own tests
4. `src/fan-out.ts`: waits for the first reply to start before sending the rest
5. `src/usage.ts`: works out the hit rate and the relative cost
6. `src/pitfalls.ts`: the counterexamples
