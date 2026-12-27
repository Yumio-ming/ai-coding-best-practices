# Stop generating when the user leaves: reproduce and fix

Environment: Windows 11, Node.js 22.23.1, Next.js 16.5.3, React 19.3.1, @anthropic-ai/sdk 1.25.0, 2026-12-27.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p streaming-cancellation
```

No API key is needed. The tests start the production build of Next.js and point the real SDK at a local fake server that streams one character every 10 ms or so and records when the other side disconnects. **The model replies are made up; the real Claude API was not called.**

## Results: all 15 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| User leaves mid-answer | Upstream stops after 3 of 200 characters | **Upstream generates all 200** |
| User leaves while the model is still thinking | Upstream stops at once, 0 characters sent | **With `cancel()` but no signal, it takes 503 ms to stop, until the first character arrives (500 ms of simulated thinking)** |
| Upstream fails mid-answer | Status is still 200, last event is `error`, details stay in the log | **The browser sees a normal, complete response** |
| Upstream closes without an end event | Reported as failed | **With `create({ stream: true })`, the loop ends without an error** |
| `create({ stream: true })` is aborted | Not used | **The loop ends without an error, so half an answer looks complete** |
| Timeout | User gets an `error` event and upstream stops | Not tested |
| Empty question | 400, the model is not called | Not tested |

The character counts vary a little between runs.

The page was also checked by hand in Microsoft Edge: the Stop button, asking a new question while one is running, an upstream error, and leaving the page. All four behaved as expected. This check is not part of the test suite.

## Where to start reading

1. `lib/answer.ts`: calls the model and sorts every ending into complete, cancelled or failed
2. `app/api/chat/route.ts`: passes `request.signal` on
3. `lib/ndjson.ts`: turns events into a response body, and back in the browser
4. `app/chat.tsx`: stop, replace and leave
5. `lib/leaky.ts`: the counterexample

The route has no sign-in or rate limiting. Add both before using it in a real project.
