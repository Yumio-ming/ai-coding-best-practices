/** 把一小段时间内收到的文字合成一次更新。 */
export function createTextBatcher(onText: (text: string) => void, intervalMs = 50) {
  let buffer = ''
  let timer: ReturnType<typeof setTimeout> | undefined

  function flush() {
    clearTimeout(timer)
    timer = undefined
    if (!buffer) return
    const text = buffer
    buffer = ''
    onText(text)
  }

  return {
    push(text: string) {
      buffer += text
      // 用 setTimeout，不用 requestAnimationFrame：标签页在后台时后者会暂停。
      timer ??= setTimeout(flush, intervalMs)
    },
    /** 流结束、出错或用户点停止时都要调用，否则会丢掉最后一段。 */
    flush,
  }
}
