import { cacheLife, cacheTag } from 'next/cache'
import { readProduct, readProducts } from './db.ts'

const LIST_TAG = 'products'
const productTag = (id: string) => `product:${id}`

/** 一个商品变了，哪些缓存要失效。标签和读取函数放在同一个文件，改一处就能看到另一处。 */
export const tagsAffectedBy = (id: string) => [productTag(id), LIST_TAG]

export async function getProduct(id: string) {
  'use cache'
  cacheTag(productTag(id))
  cacheLife('max') // 平时不重新读取，只靠标签失效
  return readProduct(id)
}

export async function listProducts() {
  'use cache'
  cacheTag(LIST_TAG)
  cacheLife('max')
  return readProducts()
}
