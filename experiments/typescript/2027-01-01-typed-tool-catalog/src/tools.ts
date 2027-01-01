// 把 catalog 变成 Claude 工具：生成 schema、检查输入、执行、检查输出。
import { ToolError } from '@anthropic-ai/sdk/resources/beta/messages'
import type { BetaRunnableTool } from '@anthropic-ai/sdk/lib/tools/BetaRunnableTool'
import * as z from 'zod/v4'
import { specs, toolNames, type ToolName } from './catalog.ts'
import type { DoneEvent, ToolEvent } from './events.ts'
import { ToolRefusal, type Context, type Handlers } from './handlers.ts'

/** 严格模式不接受的数值范围。从 schema 里删掉，zod 仍会在执行前检查。 */
const RANGE_KEYWORDS = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'] as const

export function inputSchema(name: ToolName) {
  const schema = z.toJSONSchema(specs[name].input, {
    io: 'input', // 描述模型该给什么：有默认值的字段可以不填
    override: ({ jsonSchema }) => {
      for (const key of RANGE_KEYWORDS) delete jsonSchema[key]
    },
  })
  return { ...schema, type: 'object' as const }
}

async function execute<N extends ToolName>(
  name: N,
  raw: unknown,
  handlers: Handlers,
  ctx: Context,
): Promise<DoneEvent<N>> {
  const input = specs[name].input.safeParse(raw)
  if (!input.success) throw new ToolRefusal(`Invalid input. ${z.prettifyError(input.error)}`)
  const result = await handlers[name](input.data, ctx)
  // TypeScript 不会去掉多余字段，parse 会。模型和前端只拿到声明过的内容。
  return { state: 'done', name, input: input.data, output: specs[name].output.parse(result) }
}

export function createTools(handlers: Handlers, ctx: Context, onEvent: (event: ToolEvent) => void) {
  const create = (name: ToolName): BetaRunnableTool => ({
    type: 'custom',
    name,
    description: specs[name].description,
    strict: true,
    input_schema: inputSchema(name),
    parse: (raw) => raw, // 检查放在 execute，失败时界面也能收到记录
    run: async (raw: unknown) => {
      try {
        const event = await execute(name, raw, handlers, ctx)
        onEvent(event)
        return JSON.stringify(event.output)
      } catch (error) {
        onEvent({ state: 'failed', name })
        if (error instanceof ToolRefusal) throw new ToolError(error.message)
        console.error(name, error)
        throw new ToolError('The tool failed. Do not assume it succeeded.')
      }
    },
  })
  return toolNames.map(create)
}
