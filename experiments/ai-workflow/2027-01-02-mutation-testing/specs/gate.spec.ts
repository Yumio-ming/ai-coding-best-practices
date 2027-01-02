import { expect, test } from 'vitest'
import { check } from '../src/gate.ts'

const report = (...mutants: { status: string; statusReason?: string }[]) => ({
  files: {
    'src/a.ts': {
      source: 'first\n  if (a > 1) {\n',
      mutants: mutants.map((m) => ({
        mutatorName: 'EqualityOperator', replacement: 'a >= 1', location: { start: { line: 2 } }, ...m,
      })),
    },
  },
})
const killed = { status: 'Killed' }

test('passes when every change is caught', () => {
  expect(check(report(killed, { status: 'Timeout' }))).toEqual({ problems: [], excused: [], tested: 2, caught: 2 })
})

test.each(['Survived', 'NoCoverage'])('%s shows the code and the change', (status) => {
  expect(check(report(killed, { status }))).toEqual({
    problems: [`src/a.ts:2 EqualityOperator ${status}\n  code:    if (a > 1) {\n  changed: a >= 1`],
    excused: [],
    tested: 2,
    caught: 1,
  })
})

test('changes that do not compile are not counted', () => {
  expect(check(report(killed, { status: 'CompileError' }))).toEqual({ problems: [], excused: [], tested: 1, caught: 1 })
})

test.each([
  'Ignored using a comment',
  'Ignored because of excluded mutation "EqualityOperator"',
  'Static mutant (and "ignoreStatic" was enabled)',
  undefined,
])('rejects ignoring without a written reason: %s', (statusReason) => {
  expect(check(report(killed, { status: 'Ignored', statusReason }))).toMatchObject({
    problems: ['src/a.ts:2 EqualityOperator ignored without a reason'],
    excused: [],
  })
})

test.each(['Same result', 'Why: Ignored using a comment', 'Not a Static mutant'])('lists a written reason for review: %s', (statusReason) => {
  expect(check(report(killed, { status: 'Ignored', statusReason }))).toMatchObject({
    problems: [],
    excused: [`src/a.ts:2 EqualityOperator ignored: ${statusReason}`],
  })
})

test('fails when nothing was tested', () => {
  expect(check({ files: {} }).problems).toEqual(['No change was tested'])
})
