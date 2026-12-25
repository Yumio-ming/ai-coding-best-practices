import {
  END,
  ReducedValue,
  START,
  StateGraph,
  StateSchema,
  type BaseCheckpointSaver,
} from '@langchain/langgraph'
import { z } from 'zod'
import { MAX_DRAFTS, type Deps } from './deps.ts'

const Finding = z.object({ source: z.enum(['docs', 'issues']), text: z.string() })

export const State = new StateSchema({
  question: z.string(),
  // 两个并行节点都会写，所以必须说明怎样合并。
  findings: new ReducedValue(
    z.array(Finding).default(() => []),
    { reducer: (left, right) => left.concat(right) },
  ),
  // 其余字段每一步只有一个节点写，后写的覆盖先写的，正是想要的行为。
  draft: z.string().default(''),
  feedback: z.string().default(''),
  approved: z.boolean().default(false),
  drafts: z.number().default(0),
  status: z.enum(['running', 'published', 'needs_human']).default('running'),
})

/** 路由只读状态、不做副作用，所以可以脱离图单独测试。 */
export function afterReview(state: { approved: boolean; drafts: number }) {
  if (state.approved) return 'publish'
  if (state.drafts >= MAX_DRAFTS) return 'askHuman'
  return 'write'
}

export function buildGraph(deps: Deps, checkpointer?: BaseCheckpointSaver) {
  return new StateGraph(State)
    .addNode('searchDocs', async (s) => ({ findings: await deps.searchDocs(s.question) }))
    .addNode('searchIssues', async (s) => ({ findings: await deps.searchIssues(s.question) }))
    .addNode('write', async (s) => ({
      draft: await deps.write({ question: s.question, findings: s.findings, feedback: s.feedback }),
      drafts: s.drafts + 1,
    }))
    .addNode('review', async (s) => deps.review(s.draft))
    .addNode('publish', () => ({ status: 'published' as const }))
    .addNode('askHuman', () => ({ status: 'needs_human' as const }))
    .addEdge(START, 'searchDocs')
    .addEdge(START, 'searchIssues')
    // 数组形式：等两个检索都完成，才写一次。
    .addEdge(['searchDocs', 'searchIssues'], 'write')
    .addEdge('write', 'review')
    .addConditionalEdges('review', afterReview, ['publish', 'askHuman', 'write'])
    .addEdge('publish', END)
    .addEdge('askHuman', END)
    .compile({ checkpointer })
}
