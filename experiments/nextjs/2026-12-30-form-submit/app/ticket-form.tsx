'use client'

import { startTransition, useActionState, useRef, type FormEvent } from 'react'
import type { FormState, Result } from '@/lib/ticket'
import { createTicket } from './actions'

export function TicketForm({ requestKey }: { requestKey: string }) {
  const form = useRef<HTMLFormElement>(null)

  const [state, submit, pending] = useActionState(
    async (previous: FormState, formData: FormData): Promise<FormState> => {
      try {
        const next = await createTicket(formData)
        if (next.result?.status === 'saved') form.current?.reset()
        return next
      } catch {
        // 断网、超时或服务器出错。编号不变，重试才安全。
        return { requestKey: previous.requestKey, result: { status: 'unknown' } }
      }
    },
    { requestKey },
  )

  // 自己处理 onSubmit，React 就不会在 action 结束后清空表单。
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(() => submit(formData))
  }

  const errors = state.result?.status === 'invalid' ? state.result.errors : {}

  return (
    // 保留 action：页面的 JavaScript 还没加载完就提交时，由它接手。
    <form ref={form} action={submit} onSubmit={handleSubmit}>
      <input type="hidden" name="requestKey" value={state.requestKey} />
      <p>
        <label>
          标题 <input name="title" aria-invalid={!!errors.title} aria-describedby="title-error" />
        </label>{' '}
        <span id="title-error">{errors.title}</span>
      </p>
      <p>
        <label>
          分类{' '}
          <select name="category" aria-invalid={!!errors.category} aria-describedby="category-error">
            <option value="">请选择</option>
            <option value="bug">故障</option>
            <option value="billing">账单</option>
            <option value="other">其他</option>
          </select>
        </label>{' '}
        <span id="category-error">{errors.category}</span>
      </p>
      <p>
        <label>
          说明{' '}
          <textarea name="details" aria-invalid={!!errors.details} aria-describedby="details-error" />
        </label>{' '}
        <span id="details-error">{errors.details}</span>
      </p>
      <button disabled={pending}>{pending ? '提交中…' : '提交'}</button>
      <p role="status">{!pending && state.result && message(state.result)}</p>
    </form>
  )
}

function message(result: Result): string {
  switch (result.status) {
    case 'saved':
      return `已保存，编号 ${result.id}`
    case 'invalid':
      return '还没有保存，请修改标出的内容'
    case 'already-saved':
      return `上一次其实已经保存（编号 ${result.id}），内容是修改前的。再次提交会新建一条`
    case 'unknown':
      return '没有收到结果，内容还在。可以直接重试，不会重复保存'
  }
}
