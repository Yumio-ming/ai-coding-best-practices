// 界面：每个工具都必须有自己的显示方式，少写一个就编译不过。换成 React 组件也是同样的写法。
import type { ToolName } from './catalog.ts'
import type { DoneEvent, ToolEvent } from './events.ts'

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`

const views: { [N in ToolName]: (event: DoneEvent<N>) => string } = {
  get_order: ({ output }) => `Order ${output.orderId}: ${output.status}, ${money(output.totalCents)}`,
  list_orders: ({ input, output }) => `${output.orders.length} orders (asked for up to ${input.limit})`,
}

function renderDone<N extends ToolName>(name: N, event: DoneEvent<N>) {
  return views[name](event)
}

export function render(event: ToolEvent): string {
  switch (event.state) {
    case 'done':
      return renderDone(event.name, event)
    case 'failed':
      return `${event.name} failed`
    case 'unreadable':
      return `${event.name}: this record can no longer be shown`
  }
}
