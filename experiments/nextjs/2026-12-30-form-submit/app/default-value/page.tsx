'use client'

import { useActionState } from 'react'
import { createNaive, type NaiveState } from '../naive/actions'

type State = NaiveState & { values?: Record<string, string> }

const strings = (formData: FormData) =>
  Object.fromEntries([...formData].filter((entry): entry is [string, string] => typeof entry[1] === 'string'))

/** 官方文档里的办法：把提交的值放进 defaultValue。文本能保住，下拉框和等待期间的输入保不住。 */
export default function Page() {
  const [{ errors, values }, submit, pending] = useActionState(
    async (previous: State, formData: FormData): Promise<State> => ({
      ...(await createNaive(previous, formData)),
      values: strings(formData),
    }),
    {},
  )
  return (
    <form action={submit}>
      <input name="title" aria-label="标题" defaultValue={values?.title} />
      <select name="category" aria-label="分类" defaultValue={values?.category}>
        <option value="">请选择</option>
        <option value="bug">故障</option>
      </select>
      <textarea name="details" aria-label="说明" defaultValue={values?.details} />
      <button disabled={pending}>提交</button>
      <p role="status">{Object.values(errors ?? {}).join('，')}</p>
    </form>
  )
}
