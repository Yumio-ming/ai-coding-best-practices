// 存进数据库、发给前端的工具记录。类型从 catalog 推导，读回来时重新检查。
import * as z from 'zod/v4'
import { isToolName, specs, type ToolInput, type ToolName, type ToolOutput } from './catalog.ts'

/** 写成映射再取值：name、input、output 三者始终属于同一个工具。 */
export type DoneEvent<N extends ToolName = ToolName> = {
  [K in N]: { state: 'done'; name: K; input: ToolInput[K]; output: ToolOutput[K] }
}[N]
export type ToolEvent = DoneEvent | { state: 'failed'; name: string } | { state: 'unreadable'; name: string }

const envelope = z.object({
  state: z.enum(['done', 'failed']),
  name: z.string(),
  input: z.unknown().optional(), // 失败的记录没有这两项
  output: z.unknown().optional(),
})

function readDone<N extends ToolName>(name: N, input: unknown, output: unknown): DoneEvent<N> | undefined {
  const i = specs[name].input.safeParse(input)
  const o = specs[name].output.safeParse(output)
  return i.success && o.success ? { state: 'done', name, input: i.data, output: o.data } : undefined
}

/** 旧记录可能来自已改名的工具或旧格式：认不出就标成 unreadable，不让整个对话打不开。 */
export function readEvent(stored: unknown): ToolEvent {
  const parsed = envelope.safeParse(stored)
  if (!parsed.success) return { state: 'unreadable', name: 'unknown' }
  const { state, name, input, output } = parsed.data
  if (state === 'failed') return { state, name }
  return (isToolName(name) && readDone(name, input, output)) || { state: 'unreadable', name }
}
