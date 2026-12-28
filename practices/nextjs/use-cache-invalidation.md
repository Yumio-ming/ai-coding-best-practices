# Next.js 缓存：保存之后，让用户马上看到新内容

**解决什么问题**：用 `use cache` 缓存数据后，用户改了名称、数据库也存好了，页面却还是旧的。用户以为没保存成功，又改一遍。

**做法**

1. 标签和读取函数放在同一个文件，再写一个函数，回答“这条数据变了，哪些缓存要失效”。所有写操作都用它，不要各自手写标签。
2. 按谁触发的修改来选失效方式：

   | 场景 | 用什么 | 下一次读取 |
   |---|---|---|
   | 用户自己保存（Server Action） | `updateTag(tag)` | 等新内容 |
   | webhook 等外部通知，要立即生效 | `revalidateTag(tag, { expire: 0 })` | 等新内容 |
   | 晚一点更新也没关系 | `revalidateTag(tag, 'max')` | 先给旧内容，后台更新 |

3. 先写库，成功后再失效。
4. 详情和列表都要想到。漏掉的那个会一直旧下去，直到缓存自己到期。
5. 自己部署多个实例时，要配置共享的 `cacheHandlers`。默认的失效只对收到请求的那个实例有效。

**可复制的例子**

```ts
// lib/products.ts
const LIST_TAG = 'products'
const productTag = (id: string) => `product:${id}`
export const tagsAffectedBy = (id: string) => [productTag(id), LIST_TAG]

export async function getProduct(id: string) {
  'use cache'
  cacheTag(productTag(id))
  cacheLife('max')
  return readProduct(id)
}

// app/actions.ts（文件顶部有 'use server'；真实项目先检查登录和归属）
export async function rename(formData: FormData) {
  const { id, name } = readForm(formData)
  await writeName(id, name)
  for (const tag of tagsAffectedBy(id)) updateTag(tag)
}

// app/api/webhook/route.ts（先校验密钥）
for (const tag of tagsAffectedBy(id)) revalidateTag(tag, { expire: 0 })
```

`next.config.ts` 里要开启 `cacheComponents: true`，并写明 `partialPrefetching: true`。

**让 AI 审查时用的提示词**

```text
列出所有 'use cache' 函数和它们的标签，再列出所有写操作。
做一张表：每个写操作改了哪些数据、哪些缓存包含这些数据、它让哪些标签失效。
标出漏掉的标签，以及用户保存后用了 revalidateTag(tag, 'max') 的地方。
每个缺口先写一个“保存后重新读取”的失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/nextjs/2026-12-28-use-cache-invalidation/README.md)中 11 项测试全部通过。推荐写法保存后，详情和列表立刻是新的；换成 `'max'`，再打开时先看到一次旧名称；漏掉列表标签，列表一直是旧的。请求格式与浏览器一致，但没有在真实浏览器里点过；`cacheHandlers` 和提示词的效果尚未实测。

**不适用**：没有开启 `cacheComponents` 的项目，缓存写法不同。每次都必须最新的数据（余额、库存扣减）不要缓存。

**来源**：[updateTag](https://nextjs.org/docs/app/api-reference/functions/updateTag)、[revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag)、[cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag)、[失效的工作原理](https://nextjs.org/docs/app/guides/how-revalidation-works)

**最后验证**：2026-12-28，Next.js 16.5.3
