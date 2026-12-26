import { HumanMessage, createAgent } from 'langchain'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { BaseCheckpointSaver } from '@langchain/langgraph'
import { budget, type Limits } from './budget.ts'
import type { Deps } from './deps.ts'
import { toolErrors } from './tool-errors.ts'
import { Context, buildTools } from './tools.ts'

type Options = { model: BaseChatModel; deps: Deps; checkpointer: BaseCheckpointSaver; limits?: Limits; retryDelayMs?: number }

export type Reply = { status: 'answered'; text: string } | { status: 'stopped'; reason: 'model_calls' | 'tool_calls' }

export function buildSupport({ model, deps, checkpointer, limits, retryDelayMs }: Options) {
  const { maxModelCalls, maxToolCalls } = limits ?? { maxModelCalls: 8, maxToolCalls: 12 }
  const agent = createAgent({
    model,
    tools: buildTools(deps),
    systemPrompt: '你是售后助手。只有工具明确返回工单号，才能说工单已建好。',
    contextSchema: Context,
    checkpointer,
    middleware: [budget({ maxModelCalls, maxToolCalls }), ...toolErrors(deps.report, retryDelayMs)],
  })

  /** 调用方拿到的是明确的状态，不用从最后一句话里猜有没有答完。 */
  async function ask(threadId: string, text: string, context: Context): Promise<Reply> {
    const state = await agent.invoke(
      { messages: [new HumanMessage(text)] },
      {
        configurable: { thread_id: threadId },
        context,
        // 只当保险。每轮要走 4 步（两个钩子、模型、工具），默认的 25 步会先于 8 轮上限触发。
        recursionLimit: maxModelCalls * 4 + 5,
      },
    )
    if (state.stopReason !== 'none') return { status: 'stopped', reason: state.stopReason }
    return { status: 'answered', text: state.messages.at(-1)?.text ?? '' }
  }

  return { agent, ask }
}
