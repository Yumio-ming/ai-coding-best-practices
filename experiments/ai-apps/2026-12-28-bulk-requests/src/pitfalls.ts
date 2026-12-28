import type Anthropic from '@anthropic-ai/sdk'
import { appendFileSync } from 'node:fs'
import { buildRequest, type Item } from './bulk.ts'

// 反例 1：一次全部发出；任何一条失败，其余结果全部拿不到，但都已计费。
export async function summarizeAllAtOnce(client: Anthropic, items: Item[]) {
  return Promise.all(items.map((item) => client.messages.create(buildRequest(item))))
}

// 反例 2：在 SDK 的重试外面再套一层，两层次数相乘。
export async function retryOnTop(client: Anthropic, item: Item, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await client.messages.create(buildRequest(item))
    } catch (error) {
      if (attempt >= attempts) throw error
    }
  }
}

// 反例 3：续跑时不检查上次的最后一行有没有写完，直接往后追加。
export function appendBlindly(path: string, row: object) {
  appendFileSync(path, `${JSON.stringify(row)}\n`)
}
