export type Finding = { source: 'docs' | 'issues'; text: string }

export type Review = { approved: boolean; feedback: string }

/** 外部依赖全部从这里传入：真实项目接检索和模型，测试接假实现。 */
export type Deps = {
  searchDocs: (question: string) => Promise<Finding[]>
  searchIssues: (question: string) => Promise<Finding[]>
  write: (input: { question: string; findings: Finding[]; feedback: string }) => Promise<string>
  review: (draft: string) => Promise<Review>
}

export const MAX_DRAFTS = 3
