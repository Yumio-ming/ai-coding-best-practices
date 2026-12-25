import type Anthropic from '@anthropic-ai/sdk'

type Action = 'use' | 'retry' | 'retry_larger' | 'refused' | 'review'

// satisfies 要求每个 StopReason 都有对应处理。
// 升级 SDK 后如果多了新值，这里会编译失败，而不是等线上出错。
const POLICY = {
  end_turn: 'use',
  max_tokens: 'retry_larger',
  schema_enforcement_failed: 'retry',
  refusal: 'refused',
  // 本例没有工具和 stop_sequences，也不会靠重试解决上下文超限。
  tool_use: 'review',
  pause_turn: 'review',
  stop_sequence: 'review',
  model_context_window_exceeded: 'review',
} satisfies Record<Anthropic.StopReason, Action>

// 类型只覆盖已安装的 SDK；服务端可能先返回新值，所以运行时也要兜底。
export function actionFor(reason: string | null): Action {
  return reason !== null && Object.hasOwn(POLICY, reason)
    ? POLICY[reason as Anthropic.StopReason]
    : 'review'
}
