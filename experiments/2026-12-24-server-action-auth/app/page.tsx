import { Suspense } from 'react'
import { listItems } from '@/lib/db'
import { getUserId } from '@/lib/session'
import { completeItem, completeItemUnsafe } from './actions'
import { ItemForm } from './item-form'

export default function Page() {
  return (
    <Suspense fallback={<p>加载中…</p>}>
      <Items />
    </Suspense>
  )
}

async function Items() {
  const userId = await getUserId()
  const items = userId ? await listItems(userId) : []

  // 演示需要：未登录也渲染表单，方便测试直接提交的情况。
  const itemId = items[0]?.id ?? 'item-alice'
  return (
    <main>
      <ul>
        {items.map((item) => (
          <li key={item.id} data-item={item.id} data-completed={item.completed}>
            {item.title}
          </li>
        ))}
      </ul>
      <ItemForm name="safe" itemId={itemId} action={completeItem} />
      <ItemForm name="unsafe" itemId={itemId} action={completeItemUnsafe} />
    </main>
  )
}
