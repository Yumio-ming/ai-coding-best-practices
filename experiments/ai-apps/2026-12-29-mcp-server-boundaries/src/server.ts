import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import type { Docs } from './docs.ts'
import { guarded, ToolError } from './tool-result.ts'

const MAX_CHARS = 20_000
const MAX_SNIPPET = 200

export function createServer(docs: Docs) {
  const server = new McpServer({ name: 'docs', version: '1.0.0' })

  server.registerTool(
    'search_docs',
    {
      description: 'Find lines in the Markdown docs that contain a text. Returns path:line: text.',
      // strictObject：参数名写错时报错，而不是悄悄忽略。
      inputSchema: z.strictObject({
        query: z.string().trim().min(2).max(200).describe('Plain text, case-insensitive'),
        limit: z.number().int().min(1).max(50).default(20),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded('search_docs', async ({ query, limit }) => {
      const needle = query.toLowerCase()
      const hits: string[] = []
      for (const path of await docs.list()) {
        const lines = (await docs.readLines(path)) ?? []
        for (const [index, line] of lines.entries()) {
          if (!line.toLowerCase().includes(needle)) continue
          if (hits.length === limit) {
            return `${hits.join('\n')}\n\n[More matches exist. Use a more specific query.]`
          }
          hits.push(`${path}:${index + 1}: ${line.trim().slice(0, MAX_SNIPPET)}`)
        }
      }
      return hits.length > 0 ? hits.join('\n') : `No matches for "${query}". Try a shorter or different word.`
    }),
  )

  server.registerTool(
    'read_doc',
    {
      description: 'Read part of one Markdown doc. Long docs come in pages; the last line says how to continue.',
      inputSchema: z.strictObject({
        path: z.string().min(1).max(500).describe('Path as returned by search_docs, e.g. guide/setup.md'),
        startLine: z.number().int().min(1).default(1),
        maxLines: z.number().int().min(1).max(500).default(200),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded('read_doc', async ({ path, startLine, maxLines }) => {
      const lines = await docs.readLines(path)
      if (!lines) throw new ToolError(`No readable doc at "${path}". Use search_docs to find valid paths.`)
      if (startLine > lines.length) {
        throw new ToolError(`"${path}" has only ${lines.length} lines. Use a smaller startLine.`)
      }
      return page(lines, startLine, maxLines)
    }),
  )

  return server
}

/** 行数和字符数都有上限，先到哪个就停在哪个。 */
function page(lines: string[], startLine: number, maxLines: number) {
  const taken: string[] = []
  let chars = 0
  for (const line of lines.slice(startLine - 1, startLine - 1 + maxLines)) {
    if (taken.length > 0 && chars + line.length > MAX_CHARS) break
    // 单独一行就超限时截断它，否则会永远卡在这一行。
    taken.push(line.length > MAX_CHARS ? line.slice(0, MAX_CHARS) + ' [line cut]' : line)
    chars += line.length + 1
  }
  const end = startLine + taken.length - 1
  const more = end < lines.length ? ` Continue with startLine=${end + 1}.` : ' End of doc.'
  return `${taken.join('\n')}\n\n[Lines ${startLine}-${end} of ${lines.length}.${more}]`
}
