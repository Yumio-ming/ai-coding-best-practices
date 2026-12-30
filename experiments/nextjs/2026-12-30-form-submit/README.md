# Form submission: keep the input, save once

Environment: Windows 11, Node.js 22.23.1, Next.js 16.5.3, React 19.3.1, Microsoft Edge (headless), 2026-12-30.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p form-submit
```

The tests start the production build and drive a real browser. They use the Edge or Chrome already installed on your machine; nothing is downloaded. Network faults are injected in the browser, so the app contains no test hooks.

To try it by hand, run `pnpm dev` in this folder and open `/`, `/naive` or `/default-value`. Saved tickets are listed at `/tickets`.

## Results: all 14 tests pass

| What happens | Recommended (`/`) | Counterexample (`/naive`) |
|---|---|---|
| One field is invalid | All input stays | **All three fields are cleared** |
| The ticket is saved, but the response is lost | Input stays; retrying leaves one ticket | **An error page replaces the form; filling it in again creates a second ticket** |
| Two submits fire back to back | One ticket | **Two tickets, even though the button is disabled while pending** |

The second counterexample (`/default-value`) returns the submitted values and passes them to `defaultValue`. Text comes back, but **the select is emptied and anything typed while waiting is lost**.

Also tested on the recommended form:

- The request never leaves the browser, or the server answers 500: input stays, and retrying leaves one ticket.
- The response is lost and the user edits before retrying: the form says the earlier version was already saved and keeps the edits.
- After a successful save, submitting the same content again creates a new ticket.
- Submitting before the JavaScript has loaded still saves, and nothing ends up in the URL.
- Every page load gets a different request key.

## Where to start reading

1. `app/ticket-form.tsx`: the form
2. `app/actions.ts` and `lib/store.ts`: save once per request key
3. `app/page.tsx`: where the key comes from
4. `app/naive/page.tsx` and `app/default-value/page.tsx`: counterexamples
5. `test/form.test.ts` and `test/naive.test.ts`

Data is kept in memory. There is no sign-in; add it before using this in a real project. See [Server Action authorization](../../security/2026-12-24-server-action-auth/README.md).
