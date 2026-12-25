# Structured output stop reasons: reproduce and handle

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, @anthropic-ai/sdk 1.25.0, Zod 4.6.7, 2026-12-25.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p structured-output-stop-reason
```

No API key is needed. The tests use the real SDK to send HTTP requests to a local fake server. **The model replies are made up; the real Claude API was not called.**

## Results: all 9 tests pass

| Simulated reply | Recommended version | Counterexample |
|---|---|---|
| `schema_enforcement_failed` with `priority` set to `critical` | Discards the reply and retries once | **The `as` version returns `critical` as if it were valid** |
| `schema_enforcement_failed` twice in a row | Hands off to a person after 2 requests | Not tested |
| `max_tokens` with truncated JSON | Doubles the limit from 4096 to 8192 and retries | **`parse()` throws a generic error that does not mention truncation** |
| `refusal` | Returns the refusal category without retrying | Not tested |
| A stop reason the SDK does not know yet | Hands off to a person | Not tested |
| `end_turn`, but the content does not match the schema | Zod rejects it; hands off to a person | Not tested |
| `end_turn` with valid content | Returns the data after 1 request | Not tested |

Compile-time behavior was also compared by hand. With the `schema_enforcement_failed` line removed from `src/policy.ts`, type checking passes on SDK 1.23.0 but fails on 1.25.0:

```text
error TS2741: Property 'schema_enforcement_failed' is missing in type ...
```

## Where to start reading

1. `src/policy.ts`: how each stop reason is handled
2. `src/extract.ts`: checks the stop reason, then parses; at most two requests
3. `src/naive.ts`: the two counterexamples
4. `test/fake-api.ts`: tests rare replies at no cost
