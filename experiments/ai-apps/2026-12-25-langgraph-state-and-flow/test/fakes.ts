import type { Deps } from '../src/deps.ts'

/** 第 approveAt 稿通过审核；不传则永远不通过。 */
export function fakeDeps(approveAt = Infinity) {
  const calls = { write: 0, review: 0, feedback: [] as string[], findings: [] as number[] }
  const deps: Deps = {
    searchDocs: async () => [{ source: 'docs', text: '官方文档' }],
    searchIssues: async () => [{ source: 'issues', text: '已知问题' }],
    write: async ({ findings, feedback }) => {
      calls.feedback.push(feedback)
      calls.findings.push(findings.length)
      return `第 ${++calls.write} 稿`
    },
    review: async () => {
      const approved = ++calls.review >= approveAt
      return { approved, feedback: approved ? '' : `意见 ${calls.review}` }
    },
  }
  return { deps, calls }
}
