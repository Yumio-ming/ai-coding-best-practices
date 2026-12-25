import { MAX_DRAFTS, type Deps } from './deps.ts'

/** 同样的流程用普通函数写。不需要持久化、中断恢复时，这样就够了。 */
export async function answer(deps: Deps, question: string) {
  const findings = (await Promise.all([deps.searchDocs(question), deps.searchIssues(question)])).flat()

  let draft = ''
  let feedback = ''
  for (let drafts = 1; drafts <= MAX_DRAFTS; drafts++) {
    draft = await deps.write({ question, findings, feedback })
    const review = await deps.review(draft)
    if (review.approved) return { status: 'published' as const, draft, drafts, findings }
    feedback = review.feedback
  }
  return { status: 'needs_human' as const, draft, drafts: MAX_DRAFTS, findings }
}
