'use server'

import { updateTag } from 'next/cache'
import { writeName } from '../lib/db.ts'
import { tagsAffectedBy } from '../lib/products.ts'
import { readForm } from '../lib/form.ts'

/** 推荐写法：先写库，成功后让所有受影响的缓存立即过期。 */
export async function rename(formData: FormData) {
  const { id, name } = readForm(formData)
  await writeName(id, name)
  for (const tag of tagsAffectedBy(id)) updateTag(tag)
}
