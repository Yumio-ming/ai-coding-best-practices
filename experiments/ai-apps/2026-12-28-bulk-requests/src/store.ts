import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, truncateSync } from 'node:fs'

export type Saved = { key: string; id: string; text: string }

// 键里包含完整的请求参数：改了提示词或模型，旧结果就不会被误用。
export function keyOf(id: string, params: object): string {
  return createHash('sha256').update(JSON.stringify([id, params])).digest('hex')
}

// 每行一条结果，完成一条写一条。同一个文件只能由一个进程写。
export function openStore(path: string) {
  const saved = new Map<string, Saved>()

  if (existsSync(path)) {
    const bytes = readFileSync(path)
    // 进程可能在写到一半时退出。先切掉没写完的最后一行，否则下一条会接在它后面，两条都坏。
    const end = bytes.lastIndexOf('\n') + 1
    if (end < bytes.length) truncateSync(path, end)
    for (const line of bytes.subarray(0, end).toString('utf8').split('\n')) {
      if (!line) continue
      const row = JSON.parse(line) as Saved
      saved.set(row.key, row)
    }
  }

  return {
    get: (key: string) => saved.get(key),
    add(row: Saved) {
      appendFileSync(path, `${JSON.stringify(row)}\n`)
      saved.set(row.key, row)
    },
  }
}
