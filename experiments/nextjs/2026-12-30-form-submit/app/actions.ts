'use server'

import { saveOnce } from '@/lib/store'
import { readTicket, type FormState } from '@/lib/ticket'

// 真实项目先检查登录，并把用户 ID 和编号一起作为唯一约束。
export async function createTicket(formData: FormData): Promise<FormState> {
  const requestKey = formData.get('requestKey')
  if (typeof requestKey !== 'string' || !/^[0-9a-f-]{36}$/.test(requestKey)) {
    throw new Error('requestKey 无效')
  }

  const { ticket, errors } = readTicket(formData)
  if (errors) return { requestKey, result: { status: 'invalid', errors } }

  const { id, sameContent } = await saveOnce(requestKey, ticket)
  return {
    requestKey: crypto.randomUUID(),
    result: { status: sameContent ? 'saved' : 'already-saved', id },
  }
}
