'use server'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { completeAnyItem, completeOwnedItem } from '@/lib/db'
import { getUserId } from '@/lib/session'

export type ActionState = { status: 'idle' | 'ok' | 'error'; message: string }

const Input = z.object({ itemId: z.string().min(1).max(64) })

/** 推荐写法。 */
export async function completeItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  // 1. 身份只从会话取，不接受客户端传来的 userId。
  const userId = await getUserId()
  if (!userId) return { status: 'error', message: '请先登录' }

  // 2. 校验输入的形状。
  const input = Input.safeParse({ itemId: formData.get('itemId') })
  if (!input.success) return { status: 'error', message: '参数不正确' }

  // 3. 更新时带上归属条件；不存在和无权限返回同一条消息，避免泄露 id 是否存在。
  const updated = await completeOwnedItem(input.data.itemId, userId)
  if (!updated) return { status: 'error', message: '任务不存在' }

  refresh()
  return { status: 'ok', message: '已完成' }
}

/** 反例：登录和格式都检查了，看起来很完整，但没有检查归属。 */
export async function completeItemUnsafe(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const userId = await getUserId()
  if (!userId) return { status: 'error', message: '请先登录' }

  const input = Input.safeParse({ itemId: formData.get('itemId') })
  if (!input.success) return { status: 'error', message: '参数不正确' }

  const updated = await completeAnyItem(input.data.itemId)
  if (!updated) return { status: 'error', message: '任务不存在' }

  refresh()
  return { status: 'ok', message: '已完成' }
}
