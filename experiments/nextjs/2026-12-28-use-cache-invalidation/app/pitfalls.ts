'use server'

import { revalidateTag, updateTag } from 'next/cache'
import { writeName } from '../lib/db.ts'
import { readForm } from '../lib/form.ts'
import { tagsAffectedBy } from '../lib/products.ts'

/** 反例 1：写了库，忘了让缓存失效。 */
export async function renameForgotten(formData: FormData) {
  const { id, name } = readForm(formData)
  await writeName(id, name)
}

/** 反例 2：'max' 允许先返回旧内容，保存的人会以为没存上。 */
export async function renameStale(formData: FormData) {
  const { id, name } = readForm(formData)
  await writeName(id, name)
  for (const tag of tagsAffectedBy(id)) revalidateTag(tag, 'max')
}

/** 反例 3：只想到详情页，漏了列表。 */
export async function renameDetailOnly(formData: FormData) {
  const { id, name } = readForm(formData)
  await writeName(id, name)
  updateTag(`product:${id}`)
}
