import 'server-only'

export type Item = {
  id: string
  ownerId: string
  title: string
  completed: boolean
}

// 演示用的内存数据，进程重启后还原。真实项目换成数据库。
const store = globalThis as typeof globalThis & { demoItems?: Item[] }
const items = (store.demoItems ??= [
  { id: 'item-alice', ownerId: 'alice', title: 'Alice 的任务', completed: false },
  { id: 'item-bob', ownerId: 'bob', title: 'Bob 的任务', completed: false },
])

export async function listItems(ownerId: string): Promise<Item[]> {
  return items.filter((item) => item.ownerId === ownerId)
}

/** 归属条件写在更新语句里，等价于 UPDATE ... WHERE id = ? AND owner_id = ?。 */
export async function completeOwnedItem(id: string, ownerId: string): Promise<boolean> {
  const item = items.find((row) => row.id === id && row.ownerId === ownerId)
  if (!item) return false
  item.completed = true
  return true
}

/** 反例：只按 id 更新。 */
export async function completeAnyItem(id: string): Promise<boolean> {
  const item = items.find((row) => row.id === id)
  if (!item) return false
  item.completed = true
  return true
}
