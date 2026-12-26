import { AIMessage, ToolMessage, createMiddleware } from 'langchain'
import { z } from 'zod'

export type Limits = { maxModelCalls: number; maxToolCalls: number }

const State = z.object({
  modelCalls: z.number().default(0),
  toolCalls: z.number().default(0),
  stopReason: z.enum(['none', 'model_calls', 'tool_calls']).default('none'),
})

/** 限制一次提问的花费。到上限时正常收尾，并在状态里写明原因。 */
export const budget = ({ maxModelCalls, maxToolCalls }: Limits) =>
  createMiddleware({
    name: 'Budget',
    stateSchema: State,
    // 在开头清零。放在结尾清零的话，中途停下或报错就轮不到它，会话会一直被拦。
    beforeAgent: () => ({ modelCalls: 0, toolCalls: 0, stopReason: 'none' as const }),
    beforeModel: {
      canJumpTo: ['end'],
      hook: (state) =>
        state.modelCalls >= maxModelCalls
          ? { stopReason: 'model_calls' as const, jumpTo: 'end' as const }
          : { modelCalls: state.modelCalls + 1 },
    },
    afterModel: {
      canJumpTo: ['end'],
      hook: (state) => {
        const last = state.messages.at(-1)
        const calls = AIMessage.isInstance(last) ? (last.tool_calls ?? []) : []
        // 模型一次可以要求很多个调用，所以按个数算，不按轮数算。
        const toolCalls = state.toolCalls + calls.length
        if (toolCalls <= maxToolCalls) return { toolCalls }
        return {
          stopReason: 'tool_calls' as const,
          jumpTo: 'end' as const,
          // 每个调用都要有对应的结果，否则下一轮的消息记录不完整。
          messages: calls.map(
            (call) =>
              new ToolMessage({
                content: '已达到调用上限，没有执行。',
                tool_call_id: call.id ?? '',
                name: call.name,
                status: 'error',
              }),
          ),
        }
      },
    },
  })
