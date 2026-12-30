'use client'

import { useActionState } from 'react'
import { createNaive } from './actions'

/** 反例：看起来很完整，有错误提示，提交时也禁用了按钮。 */
export default function Page() {
  const [state, submit, pending] = useActionState(createNaive, {})
  return (
    <form action={submit}>
      <input name="title" aria-label="标题" />
      <select name="category" aria-label="分类">
        <option value="">请选择</option>
        <option value="bug">故障</option>
      </select>
      <textarea name="details" aria-label="说明" />
      <button disabled={pending}>提交</button>
      <p role="status">
        {state.savedId ? `已保存，编号 ${state.savedId}` : Object.values(state.errors ?? {}).join('，')}
      </p>
    </form>
  )
}
