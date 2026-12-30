import 'server-only'
import type { Ticket } from './ticket.ts'

type Row = Ticket & { id: number; requestKey: string | null }

// 演示用的内存数据，进程重启后清空。真实项目换成数据库。
const store = globalThis as typeof globalThis & { demoTickets?: Row[] }
const rows = (store.demoTickets ??= [])

export async function listTickets(): Promise<Row[]> {
  return rows
}

/**
 * 同一个编号只存一次。查找和写入之间没有 await，所以不会被另一个请求插进来。
 * 数据库里要靠唯一约束，不能先查再写：
 *   UNIQUE (user_id, request_key)
 *   INSERT ... ON CONFLICT (user_id, request_key) DO NOTHING RETURNING id
 * 没有返回行，就说明已经存过，再按编号读出来比较内容。
 */
export async function saveOnce(
  requestKey: string,
  ticket: Ticket,
): Promise<{ id: number; sameContent: boolean }> {
  const existing = rows.find((row) => row.requestKey === requestKey)
  if (existing) {
    const sameContent =
      existing.title === ticket.title &&
      existing.category === ticket.category &&
      existing.details === ticket.details
    return { id: existing.id, sameContent }
  }
  const id = rows.length + 1
  rows.push({ ...ticket, id, requestKey })
  return { id, sameContent: true }
}

/** 反例：每次调用都新增一行。 */
export async function saveAlways(ticket: Ticket): Promise<number> {
  const id = rows.length + 1
  rows.push({ ...ticket, id, requestKey: null })
  return id
}
