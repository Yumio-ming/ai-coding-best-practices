# Bulk Claude requests: limit concurrency, pause together, resume

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @anthropic-ai/sdk 1.25.0, 2026-12-28.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p bulk-requests
```

No API key is needed. The tests use the real SDK to send HTTP requests to a local fake server. **The replies, rate limits and spend limits are made up; the real Claude API was not called.**

## Results: all 16 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| Many items | At most 4 requests at a time for 30 items | **`Promise.all` sends all 100 at once** |
| One item fails | With 2 bad items out of 10, the other 8 succeed and are saved | **The other 99 finish on the server, but the caller gets none of them** |
| Rate limit with `retry-after: 1`, 4 workers | 1 rejected request; the others wait | **4 rejected requests** |
| Monthly spend cap (429) | 1 request, then the whole run stops | **3 requests with the SDK's default retries** |
| Your own spend limit (400) | 1 request, then the whole run stops | Not tested |
| Server error, with a second retry loop around the SDK | Not tested | **9 requests for one item** |
| Process killed partway through | Saved items are not requested again; at most 3 in-flight items are repeated | Not tested |
| Last line of the results file is cut off | The partial line is dropped and new results stay valid | **The next result is glued to it and both are unreadable** |

The tests also cover a manual stop, five failures in a row, duplicate IDs, and changed request parameters.

## Where to start reading

1. `src/bulk.ts`: the worker loop, and what happens after each success or failure
2. `src/gate.ts`: the SDK middleware that makes every request wait together
3. `src/store.ts`: one line per result, and how a restart skips finished work
4. `src/errors.ts`: which errors stop the whole run
5. `src/pitfalls.ts`: the counterexamples
