import { tool } from 'langchain'
import { z } from 'zod'
import type { Deps } from './deps.ts'

export const buildTools = (deps: Deps) => ({
  fetchPage: tool(({ url }: { url: string }) => deps.fetchPage(url), {
    name: 'fetch_page',
    description: '读取一个网页的正文',
    schema: z.object({ url: z.string() }),
  }),
  publish: tool(async (input: { title: string; body: string }) => `已发布：${(await deps.publish(input)).url}`, {
    name: 'publish',
    description: '把文章发布到官网',
    schema: z.object({ title: z.string(), body: z.string() }),
  }),
})
