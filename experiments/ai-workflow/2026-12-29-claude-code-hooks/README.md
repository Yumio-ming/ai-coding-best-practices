# Claude Code hooks: protect files, check before stopping

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, Claude Code 2.1.358, 2026-12-29.

Two hooks you can copy into a project. One stops Claude from editing protected files. The other runs your checks before Claude may finish.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p claude-code-hooks
```

These 15 tests start the hooks as real processes, the way Claude Code does. They don't need Claude Code or an API key.

Another 8 tests run the real Claude Code against a scripted local API. They cost nothing and don't touch your own Claude Code settings. In Bash, from this folder:

```bash
CLAUDE_BIN=<path-to-claude-executable> pnpm e2e
```

## Results: 15 hook tests and 8 end-to-end tests pass

| Situation, in the real Claude Code | Recommended version | Counterexample |
|---|---|---|
| Claude writes to a CI workflow | Blocked, and Claude sees why | **The hook throws, exits with 1, and the file is changed** |
| The hook script is missing | Blocked by `onFailure: "block"` | **The file is changed** |
| Claude says "done" while the check fails | Sent back with the check output | **Let through the second time, still failing** |
| Claude never manages to fix it | Stops after 3 blocks and shows `NOT VERIFIED` | **Blocked 12 times, until the turn limit ended the run** |

The hook tests also cover Windows paths, changes made through shell commands, changes that were already committed, interrupted turns, check timeouts, and leaving the Git staging area alone.

As an extra check, eight protections were removed one at a time. At least one test failed each time, after the timeout test was made stricter.

**The model's replies were scripted.** The tests show what Claude Code does with the hooks, not how well a real model reacts to the messages. Only Windows was tested.

## Use it in your project

1. Copy `template/.claude/hooks/` into your project. If you already have a `.claude/settings.json`, merge the `hooks` part instead of replacing the file.
2. Edit the protected paths in `shared.mts`.
3. Add a `check` script to `package.json`, for example `"check": "tsc --noEmit && node --test"`.

You need Git, Node.js 22.18 or later, and Claude Code 2.1.295 or later.

## Where to start reading

1. `template/.claude/settings.json`: which hook runs when
2. `template/.claude/hooks/protect-files.mts` and `shared.mts`: the file guard
3. `template/.claude/hooks/check-before-stop.mts`: the check before finishing
4. `pitfalls/`: four counterexamples
5. `e2e/`: how to test hooks with the real Claude Code and a fake API
