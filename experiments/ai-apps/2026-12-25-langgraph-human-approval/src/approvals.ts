import { Command } from '@langchain/langgraph'
import type { Ask, Decision, RefundGraph } from './graph.ts'

const thread = (requestId: string) => ({ configurable: { thread_id: requestId } })

/** 从存档里读出待审批的内容。进程重启后照样能读到。 */
export async function pendingApproval(graph: RefundGraph, requestId: string) {
  const snapshot = await graph.getState(thread(requestId))
  const pending = snapshot.tasks.flatMap((task) => task.interrupts)[0]
  return pending?.id ? { id: pending.id, ask: pending.value as Ask } : undefined
}

/**
 * 提交审批。approvalId 是审批人打开页面时拿到的那一个。
 * 真实项目要在这之前，用服务端的登录身份检查这个人能不能批，不能信请求里的名字。
 */
export async function decide(graph: RefundGraph, requestId: string, approvalId: string, decision: Decision) {
  const pending = await pendingApproval(graph, requestId)
  // 重复点击、旧页面、编号写错：LangGraph 都不报错，所以自己拦。
  if (pending?.id !== approvalId) return { ok: false as const, reason: 'not_pending' as const }
  // 按 ID 恢复，答案只会交给这一道审批。
  const state = await graph.invoke(new Command({ resume: { [approvalId]: decision } }), thread(requestId))
  return { ok: true as const, status: state.status }
}
