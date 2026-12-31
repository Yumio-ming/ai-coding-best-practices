# Streaming chat: render only what changed

Environment: Windows 11, Node.js 22.23.1, React 19.3.1, react-markdown 10.1.0, marked 18.4.5, Microsoft Edge (headless), 2026-12-31.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p streaming-chat-render
```

To measure in a real browser, build first, then run `pnpm measure` in this folder. It takes about half a minute and uses the Edge or Chrome already installed. Close other heavy programs first.

To try it by hand, run `pnpm dev` and open `/?variant=recommended`. Other variants: `naive`, `inline`, `memo`, `blocks`.

No model is called. The answer is fixed text, streamed by a timer.

## Results: all tests pass

There are 16 tests. Each runs twice, without and with React Compiler (32 in total).

The render tests count how often Markdown is really parsed:

| Version | History parsed again on every update? | Same, with React Compiler | Cost when the answer doubles |
|---|---|---|---|
| Recommended | No | No | About 2x |
| Markdown written directly inside `map` | **Yes** | **Yes** | Not measured |
| `memo`, but with an inline callback | **Yes** | No | Not measured |
| `memo` on the whole message only | No | No | **About 4x** |

Changing the message object in place is worse than slow: `memo` skips the update and **the page keeps showing the old text**.

Browser measurement: production build without React Compiler, 10 old messages, one new answer in 12-character chunks every 10 ms. Script time includes the first render. Two runs gave the same script times within 0.1 s.

| Variant | Time until the answer is complete | Script time |
|---|---|---|
| `naive` | 9.9 s | 9.3 s |
| `inline` | 9.7 s | 9.3 s |
| `memo` | 3.2 s | 1.7 s |
| `blocks` (recommended, without batching) | 3.3 s | 0.6 s |
| `recommended` | 3.3 s | 0.4 s |

The first two cannot keep up with the stream. Absolute numbers depend on the machine.

## Where to start reading

1. `src/message-list.tsx`: the recommended list
2. `src/split-blocks.ts`: splitting Markdown, and when not to
3. `src/messages.ts` and `src/text-batcher.ts`: updating state
4. `src/pitfalls.tsx`: counterexamples
5. `test/render.test.tsx`: how parsing is counted

`react-compiler.ts` exists only for the comparison.
