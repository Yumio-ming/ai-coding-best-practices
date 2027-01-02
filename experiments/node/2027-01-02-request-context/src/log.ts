import { currentContext } from './context.ts'

export type Entry = { event: string; requestId?: string | undefined; [field: string]: unknown }
export type Log = (event: string, fields?: Record<string, unknown>) => void

// 业务代码只管写发生了什么，请求编号自动带上。
export const createLog = (write: (entry: Entry) => void): Log => (event, fields = {}) =>
  write({ ...fields, event, requestId: currentContext()?.requestId })
