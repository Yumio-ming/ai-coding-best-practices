import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createTextBatcher } from '../src/text-batcher.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('50 毫秒内的多段文字合成一次更新，顺序不变', () => {
  const onText = vi.fn()
  const batcher = createTextBatcher(onText)
  for (const text of ['你', '好', '！']) batcher.push(text)
  expect(onText).not.toHaveBeenCalled()
  vi.advanceTimersByTime(50)
  expect(onText.mock.calls).toEqual([['你好！']])
})

test('持续有文字时也按时更新，不会一直推迟', () => {
  const onText = vi.fn()
  const batcher = createTextBatcher(onText)
  for (let i = 0; i < 20; i++) {
    batcher.push('x')
    vi.advanceTimersByTime(10)
  }
  expect(onText).toHaveBeenCalledTimes(4)
})

test('结束时立刻交出剩余文字，且只交一次', () => {
  const onText = vi.fn()
  const batcher = createTextBatcher(onText)
  batcher.push('最后一段')
  batcher.flush()
  vi.advanceTimersByTime(100)
  expect(onText.mock.calls).toEqual([['最后一段']])
})
