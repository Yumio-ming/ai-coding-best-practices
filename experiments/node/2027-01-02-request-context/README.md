# Request context: know whose request spent the tokens

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @anthropic-ai/sdk 1.25.0, 2027-01-02. The tests also pass on Node.js 24.24.0 and 26.15.1.

A streaming chat endpoint. Each question triggers two model calls and one document lookup. Every log line carries the request ID, and one final line per request reports its total tokens.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p request-context
```

No API key or internet access is needed. **The model is a local fake that sends made-up token counts; no real model was called.** The SDK, HTTP and streaming are real.

## Results: all 12 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| Several users ask at once | 20 users: every total matches the fake API's own records | **Global variable: all usage goes to the last user** |
| The answer is streamed | Right request from the first piece to the last | **The answer looks fine, but the request's total is 0** |
| Lookups from two users are merged | Each keeps their own permissions; the log lists both requests | **User B reads a document only A may see** |
| The user leaves midway | Recorded and marked incomplete; generation stops | Not tested |
| The model's connection drops midway | Error logged with the request ID; the response fails visibly | Not tested |
| A model call outside any request | Works, and logs a warning you can alert on | Not tested |

Two extra checks, not part of the test suite:

- **Real Next.js 16.5.3 server** (Node.js 22, 24 and 26): a Route Handler that streams a generator lost the context. With `keepContext` it was kept throughout.
- **Removing protections**: 16 protections were removed or weakened one at a time, and the tests caught all 16. The one about keeping `request` in memory fails on Node.js 22 and 24 only; the problem did not appear on 26.

## Where to start reading

1. `src/context.ts`: the whole mechanism, about 40 lines
2. `src/handler.ts`: where a request starts and really ends
3. `src/ai.ts`: the single place that records tokens
4. `src/docs.ts`: work shared by several requests
5. `src/pitfalls.ts`: the counterexamples
