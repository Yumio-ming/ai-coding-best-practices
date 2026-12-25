# pnpr: optional faster dependency resolution

[pnpr](https://pnpm.io/pnpr) is an npm registry server from the pnpm team that can resolve dependencies on pnpm's behalf. It is still in alpha, so this repository does not enable it by default. Installs work without it.

## Usage

```bash
pnpm pnpr add-user <username>                   # first time: create a local account
pnpm pnpr                                       # start; listens on 127.0.0.1:7677 only
# In another terminal:
pnpm login --registry http://127.0.0.1:7677/    # first time: sign in
pnpm_config_pnpr_server=http://127.0.0.1:7677 pnpm install
```

In PowerShell, run `$env:pnpm_config_pnpr_server = 'http://127.0.0.1:7677'` first, then `pnpm install`.

Accounts, the secret and the cache are stored in `.pnpr/`, which git ignores.

## Measured results

2026-12-25, Windows 11, pnpm 12.30.1, pnpr 0.1.0-alpha.24. Each run resolved 7 direct dependencies, including Next.js and Nx, with an empty client cache, and generated only the lockfile.

| Method | Time |
|---|---|
| Directly from npm | 5.5 / 6.1 / 5.1 s |
| pnpr, first run | 6.8 s |
| pnpr, warm cache | 3.2 / 2.8 / 2.7 s |

Both methods produced identical lockfiles.

## Limitations

- An up-to-date lockfile needs no resolution, so pnpr does not help there.
- If the server address is set but the server is not running, resolution fails. It does not fall back to npm.
- Only the official npm registry is allowed by default. Other mirrors return 403.
- Sign-in was verified through the API. The interactive `pnpm login` flow was not.
