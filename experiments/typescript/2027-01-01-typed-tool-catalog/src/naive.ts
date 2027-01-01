// 反例：schema、实现、界面各写一份，用 as 和 default 把它们连起来。
export const tools = [
  {
    name: 'get_order',
    description: 'Look up one order.',
    input_schema: { type: 'object', properties: { orderId: { type: 'string' } }, required: ['orderId'] },
  },
]

const row = { orderId: 'ord_1', status: 'paid', totalCents: 1250, internalNote: 'suspected fraud' }

export function runTool(name: string, input: unknown): string {
  switch (name) {
    case 'get_order': {
      const { orderId } = input as { orderId: string }
      return JSON.stringify({ ...row, orderId: orderId.toLowerCase() })
    }
    default:
      return 'ok'
  }
}

export function render(name: string, stored: string): string {
  switch (name) {
    case 'get_order': {
      const output = JSON.parse(stored) as { orderId: string; totalCents: number }
      return `Order ${output.orderId}: $${(output.totalCents / 100).toFixed(2)}`
    }
    default:
      return ''
  }
}
