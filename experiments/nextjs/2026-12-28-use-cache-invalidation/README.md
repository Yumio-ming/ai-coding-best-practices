# Cache invalidation after a write: reproduce and fix

Environment: Windows 11, Node.js 22.23.1, Next.js 16.5.3 with `cacheComponents`, React 19.3.1, 2026-12-28.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p use-cache-invalidation
```

The tests start two instances of the production build and a fake database that counts reads. Forms are submitted with the same request a hydrated page sends. No browser is involved.

## Results: all 11 tests pass

| After the name is saved | Save response | Next visit: detail page | Next visit: list page |
|---|---|---|---|
| Recommended: `updateTag` on both tags | New | New | New |
| Counterexample: no invalidation | No page data | **Old, and stays old** | **Old, and stays old** |
| Counterexample: `revalidateTag(tag, 'max')` | No page data | **Old once, then new** | **Old once, then new** |
| Counterexample: only the detail tag | New | New | **Old, and stays old** |

Also tested:

- Five visits to a detail page read the database once, and renaming one product leaves the cached detail page of another alone.
- A webhook using `revalidateTag(tag, { expire: 0 })` makes the next read fresh; a wrong secret gets 401 and changes nothing.
- `updateTag` in a Route Handler passes the type check and the build, then **fails with a 500 at runtime**.
- A slow read that started before the invalidation does not leave the old value in the cache.
- With the default cache, **a second instance keeps serving the old name** after the first one invalidates it.

## Where to start reading

1. `lib/products.ts`: cached reads and the list of tags each product affects
2. `app/actions.ts`: write first, then expire
3. `app/api/webhook/route.ts`: invalidation from outside
4. `app/pitfalls.ts`: three counterexamples
5. `test/invalidation.test.ts`: what users see after each one

The forms have no sign-in or ownership check. Add both before using this in a real project; see [Server Action authorization](../../security/2026-12-24-server-action-auth/README.md).
