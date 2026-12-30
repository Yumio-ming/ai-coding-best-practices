# RAG with per-user permissions

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, PGlite 0.6.4 (PostgreSQL 19.0, pgvector 1.0.0), langchain 1.6.16, Zod 4.6.7, 2026-12-30.

The assistant searches company documents. Salary documents are for HR only, and they match a salary question better than the staff handbook does. An ordinary employee asks about salaries and should get the handbook.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p rag-permission-filter
```

No API key or Docker is needed. PGlite runs PostgreSQL inside the Node.js process. **The model and the embeddings are fakes; no real model was called.** The database, row-level security, vector index and agent are real.

## Results: all 19 tests pass

The employee gets the five handbook passages in the right order, even when the vector index stops early.

| Counterexample | What happens |
|---|---|
| Search first, filter in code | **No results, although five readable passages exist** |
| Filter in the database, rely on the vector index alone | **No results with iterative scan off; fewer than five when the scan limit is reached** |
| Permissions copied into each passage | **Salaries are still found after access is revoked** |
| The model fills in `userId` | **Asking as `hana` returns the salaries** |
| The app connects as the table owner | **Row-level security is skipped, with no error** |
| Identity set on the connection | **The next request, with no identity, sees all 1,000 salary passages** |

Building an HNSW index involves randomness, so the index was rebuilt 25 times and searched with five settings each time:

- Iterative scan off: no results in all 25 runs.
- Scan limit of 100, 300 or 500: never all five, and the missing passages changed between runs.
- Default settings: all five in all 25 runs. The table has only 1,005 passages, far below the default limit of 20,000.
- `searchChunks`: correct in all 125 runs.

That measurement script is not included. The tests cover the settings "off" and 100.

The tests were also checked by breaking the code in six ways: no exact fallback, identity kept on the connection, no role switch, no policy on `chunks`, no policy on `documents`, and no `contextSchema`. Each change made at least one test fail.

## Where to start reading

1. `src/schema.ts`: who can read what, defined once
2. `src/search.ts`: identity per transaction, index search, exact fallback
3. `src/agent.ts`: the search tool, with the user taken from the session
4. `src/pitfalls.ts`: the six counterexamples
