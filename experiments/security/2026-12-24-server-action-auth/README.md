# Server Action authorization bypass: reproduce and fix

Environment: Windows 11, Node.js 22.23.1, Next.js 16.5.3, React 19.3.1, 2026-12-24.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p server-action-auth
```

The tests start the production build and submit the form as a browser would, but with someone else's `itemId`.

## Results: all 5 tests pass

| Request | Recommended version | Counterexample |
|---|---|---|
| Not signed in | Rejected | Not tested |
| Empty id | Rejected | Not tested |
| alice submits bob's task | Rejected, data unchanged | **bob's task is changed** |
| alice submits her own task | Succeeds | Not tested |

## Where to start reading

1. `app/actions.ts`: both versions side by side; the only difference is the ownership condition in the update
2. `lib/db.ts`: where the ownership condition goes
3. `test/attack.test.mjs`: how the request is forged

`lib/session.ts` uses a plain-text cookie and the data lives in memory. Both are for demonstration only; do not use them in a real project.
