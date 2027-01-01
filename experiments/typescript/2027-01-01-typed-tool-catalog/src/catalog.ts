// 唯一的定义：每个工具收什么、回什么。不含服务器代码，前端也能导入。
import * as z from 'zod/v4'

interface ToolSpec {
  description: string
  input: z.ZodObject
  output: z.ZodObject
}

const orderId = z.string().regex(/^ord_[0-9]+$/).describe('Order ID, for example ord_1')
const order = z.object({
  orderId,
  status: z.enum(['paid', 'shipped', 'refunded']),
  totalCents: z.int(),
})

// satisfies 只检查形状，不抹掉每个工具自己的类型。
export const catalog = {
  get_order: {
    description: 'Look up one order of the current customer.',
    input: z.strictObject({ orderId }),
    output: order,
  },
  list_orders: {
    description: 'List the latest orders of the current customer.',
    input: z.strictObject({
      limit: z.int().min(1).max(20).default(5).describe('How many orders, 1 to 20. Default 5.'),
    }),
    output: z.object({ orders: z.array(order) }),
  },
} satisfies Record<string, ToolSpec>

type Catalog = typeof catalog
export type ToolName = keyof Catalog
export type ToolInput = { [N in ToolName]: z.output<Catalog[N]['input']> }
export type ToolOutput = { [N in ToolName]: z.output<Catalog[N]['output']> }

/** 换成按工具名索引的写法，泛型函数里 specs[name] 才能和 ToolInput[name] 对上，不需要 as。 */
export const specs: {
  [N in ToolName]: {
    description: string
    input: z.ZodType<ToolInput[N]>
    output: z.ZodType<ToolOutput[N]>
  }
} = catalog

/** name 来自模型或数据库，是任意字符串。用 hasOwn，免得 "constructor" 也算数。 */
export const isToolName = (name: string): name is ToolName => Object.hasOwn(catalog, name)
export const toolNames = Object.keys(catalog).filter(isToolName)
