export type Ticket = { title: string; category: string; details: string }

export type FieldErrors = Partial<Record<keyof Ticket, string>>

export type Result =
  | { status: 'saved'; id: number }
  | { status: 'invalid'; errors: FieldErrors }
  /** 同一个编号已经存过，但内容和这次不同。 */
  | { status: 'already-saved'; id: number }
  /** 没收到结果：可能没存，也可能存了。 */
  | { status: 'unknown' }

export type FormState = {
  /** 代表“这一次提交”。重试时不变，存好之后才换新的。 */
  requestKey: string
  result?: Result
}

const text = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function readTicket(formData: FormData): { ticket: Ticket; errors?: FieldErrors } {
  const ticket = {
    title: text(formData, 'title'),
    category: text(formData, 'category'),
    details: text(formData, 'details'),
  }
  const errors: FieldErrors = {}
  if (!ticket.title) errors.title = '请填写标题'
  if (!['bug', 'billing', 'other'].includes(ticket.category)) errors.category = '请选择分类'
  if (ticket.details.length < 10) errors.details = '请至少写 10 个字'
  return Object.keys(errors).length > 0 ? { ticket, errors } : { ticket }
}
