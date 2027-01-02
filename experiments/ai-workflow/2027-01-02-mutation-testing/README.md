# Mutation testing: check whether AI-written tests notice broken code

Environment: Windows 11, Node.js 22.23.1, TypeScript 7.1.2, Vitest 5.1.2, StrykerJS 10.3.0, 2027-01-02.

A small refund function with two test suites. Both pass and both reach 100% coverage. StrykerJS then changes the code in many small ways and reruns the tests. A change that no test notices is a gap.

## Run

From the repository root:

```bash
pnpm install
pnpm nx run-many -t build typecheck test -p mutation-testing
```

To see the reports yourself, run these in this folder:

```bash
pnpm mutation:weak    # the counterexample, exits with 1
pnpm mutation         # the recommended tests
```

No API key or internet access is needed. **Both suites were written by hand for this example; no AI model was called.**

## Results: all 27 tests pass

| Situation | Result |
|---|---|
| Weak tests, coverage | 100% of statements, branches, functions and lines |
| Weak tests, mutation testing | **Caught 11 of 21 changes. Deleting the 30-day check goes unnoticed** |
| Recommended tests | Caught 21 of 21, and every change to the gate script's logic |
| Weak tests plus `// Stryker disable all` | **The score becomes NaN, and Stryker accepts it for a 100% threshold**; the gate script rejects it |
| Code has a bug, and expected values are copied from its output | **Caught 21 of 21, but the behaviour is wrong** |
| A test helper stops checking, in incremental mode | **Old results are reused**; `--force` shows that nothing is caught |

Stryker made 33 changes to the refund function. 12 of them do not compile, so they are not counted.

The tests that run Stryker work on copies in `.tmp/`; your source files are not modified. One Stryker run took about 12 seconds.

## Where to start reading

1. `src/refund.ts`: the rules being tested
2. `specs/refund.weak.spec.ts` and `specs/refund.spec.ts`: compare the two suites
3. `stryker.config.json`: the configuration, including what pnpm needs
4. `src/gate.ts`: what must fail the check
5. `test/limits.test.ts` and `test/incremental.test.ts`: where a perfect score misleads
