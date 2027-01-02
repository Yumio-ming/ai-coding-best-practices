type Mutant = {
  mutatorName: string
  replacement?: string
  status: string
  statusReason?: string
  location: { start: { line: number } }
}
export type MutationReport = { files: Record<string, { source: string; mutants: Mutant[] }> }

// 没写理由的注释、在配置里排除的类型、忽略静态代码：Stryker 都会填上这样开头的说明。
const NO_REASON = /^Ignored (using a comment|because of)|^Static mutant/

/** problems 不为空就不能通过；excused 是写了理由的忽略项，要由人来看。 */
export function check(report: MutationReport) {
  const problems: string[] = []
  const excused: string[] = []
  let tested = 0
  let caught = 0
  for (const [file, { source, mutants }] of Object.entries(report.files)) {
    const lines = source.split('\n')
    for (const { status, mutatorName, replacement, statusReason = 'Ignored because of an unknown rule', location } of mutants) {
      const { line } = location.start
      const where = `${file}:${line} ${mutatorName}`
      if (status === 'Killed' || status === 'Timeout') {
        tested++
        caught++
      } else if (status === 'Survived' || status === 'NoCoverage') {
        tested++
        problems.push(`${where} ${status}\n  code:    ${lines[line - 1]?.trim()}\n  changed: ${replacement}`)
      } else if (status === 'Ignored') {
        if (NO_REASON.test(statusReason)) problems.push(`${where} ignored without a reason`)
        else excused.push(`${where} ignored: ${statusReason}`)
      }
    }
  }
  if (tested === 0) problems.push('No change was tested')
  return { problems, excused, tested, caught }
}
