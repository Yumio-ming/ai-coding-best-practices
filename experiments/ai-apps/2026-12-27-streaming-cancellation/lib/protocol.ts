/**
 * 服务端发给浏览器的事件，每行一个 JSON。
 * 状态码 200 在第一个字之前就发出去了，所以“是否成功”只能由最后一个事件说明：
 * 没收到 done 或 error，就是中途断了。
 */
export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; stopReason: string }
  | { type: 'error'; message: string }
