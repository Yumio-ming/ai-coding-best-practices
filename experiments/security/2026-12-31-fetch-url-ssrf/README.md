# URL-fetching tool: public websites only

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, undici 8.14.1, @anthropic-ai/sdk 1.25.0, zod 4.6.7, 2026-12-31.

A `fetch_url` tool for Claude that reads public web pages and refuses to reach the local machine, private networks or cloud metadata services. Tricking a server into making such requests is called server-side request forgery (SSRF).

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p fetch-url-ssrf
```

No API key or internet access is needed. The tests run a tiny "internet" on your machine: `127.0.0.2` plays the public web, `127.0.0.1` plays the private network, and DNS answers come from a table. Linux and Windows accept `127.0.0.2` by default; macOS needs `sudo ifconfig lo0 alias 127.0.0.2` first (not tested). **The model is a scripted fake that obeys whatever a page says; no real model was called.**

## Results: all 15 tests pass

| Situation | Recommended version | Counterexample |
|---|---|---|
| A domain name that points to a private address | Refused | **Returns the secret: only the URL text was checked** |
| A public page that redirects to a private address | Refused | **Returns the secret: `fetch` follows redirects on its own** |
| DNS answers with a public address first, then a private one | Reads the public page; resolves once | **Returns the secret: it resolves twice, checks the first and connects to the second** |
| A private IP written directly in the URL | Refused | **Returns the secret: a check inside `lookup` never runs for an IP** |
| 19 KB of gzip that expands to 20 MB | Stops at the limit | **All 20 MB end up in memory** |
| A page tells the model to fetch a private address | The model gets a refusal | **The secret is sent to the model** |

In every refused case above, the private server received no request at all.

Extra checks, not part of the test suite:

- 14 protections were removed or weakened one at a time. The tests caught every change.
- With real DNS answers, the tool read `https://example.com`, `https://nodejs.org` and `http://github.com` (which redirects to HTTPS), and refused `localtest.me`, a public name that points to `127.0.0.1`.

## If every website is refused

Look up any domain. An answer such as `198.18.0.63` means a local proxy is running in "fake IP" mode. That range is reserved, so the tool refuses it. See the [notes](../../../docs/security/fetch-url-ssrf.md) before changing the rules.

## Where to start reading

1. `src/address.ts`: which IP addresses count as public
2. `src/safe-fetch.ts`: the four checks, in order
3. `src/tool.ts`: the Claude tool, and which errors the model may see
4. `src/pitfalls.ts`: the counterexamples
