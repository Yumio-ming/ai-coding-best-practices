'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fromNdjson } from '../lib/ndjson.ts'

type Status = 'idle' | 'running' | 'done' | 'stopped' | 'error'

const NOTE: Record<Status, string> = {
  idle: '',
  running: '正在回答…',
  done: '',
  stopped: '已停止，回答不完整',
  error: '回答中断了，请重试',
}

export function Chat() {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const current = useRef<AbortController>(null)

  // 离开页面时断开，服务端随之停止生成。
  useEffect(() => () => current.current?.abort(), [])

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = new FormData(event.currentTarget).get('question')

    current.current?.abort() // 新问题顶掉旧问题
    const controller = new AbortController()
    current.current = controller
    setText('')
    setStatus('running')

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question }),
        signal: controller.signal,
      })
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`)

      for await (const item of fromNdjson(response.body)) {
        if (controller.signal.aborted) return // 旧回答的尾巴不能写进新回答
        if (item.type === 'text') setText((previous) => previous + item.text)
        // 只有 end_turn 是说完了；max_tokens、refusal 等都不算。
        else if (item.type === 'done') setStatus(item.stopReason === 'end_turn' ? 'done' : 'stopped')
        else setStatus('error')
      }
    } catch {
      if (!controller.signal.aborted) setStatus('error')
    }
  }

  function stop() {
    current.current?.abort()
    setStatus('stopped')
  }

  return (
    <form onSubmit={ask}>
      <input name="question" aria-label="问题" required maxLength={2000} />
      <button type="submit">提问</button>
      <button type="button" onClick={stop} disabled={status !== 'running'}>
        停止
      </button>
      <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>
      <p role="status">{NOTE[status]}</p>
    </form>
  )
}
