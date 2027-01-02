import { readFileSync } from 'node:fs'
import { check, type MutationReport } from '../src/gate.ts'

const file = process.argv[2]
if (!file) throw new Error('Usage: node scripts/gate.ts <mutation report>')

const { problems, excused, tested, caught } = check(JSON.parse(readFileSync(file, 'utf8')) as MutationReport)
for (const line of [...problems, ...excused]) console.log(line)
console.log(`Tests caught ${caught} of ${tested} changes; ${problems.length} problem(s), ${excused.length} to review`)
process.exitCode = problems.length > 0 ? 1 : 0
