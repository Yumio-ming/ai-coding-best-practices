'use client'

import { useActionState } from 'react'
import type { ActionState } from './actions'

type Props = {
  name: string
  itemId: string
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
}

export function ItemForm({ name, itemId, action }: Props) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {
    status: 'idle',
    message: '',
  })

  return (
    <form action={formAction} data-form={name}>
      <input type="hidden" name="itemId" value={itemId} />
      <button disabled={pending}>{pending ? '提交中…' : `完成（${name}）`}</button>
      <p role="status">{state.message}</p>
    </form>
  )
}
