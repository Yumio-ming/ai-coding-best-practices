# AI 工具：只定义一次，漏改就编译不过

**解决什么问题**：一个 AI 工具至少要写三处：给模型看的 schema、服务器里的实现、界面上的显示。三处各写各的，再用 `as` 和 `default` 连起来，TypeScript 就帮不上忙。加了工具却忘了写实现，模型收到“ok”，以为订单真的取消了；字段改了名，界面显示 `$NaN`。两种情况都能通过编译。

**做法**

1. 用一份 `catalog` 写清每个工具的输入和输出，类型全部从它推导。
2. 实现和界面都用 `{ [N in ToolName]: ... }` 声明，少一个工具就编译不过。不写 `default` 兜底。
3. 数据从外面进来时用 zod 检查：模型给的输入、数据库里的旧记录。不用 `as`。
4. 实现的返回值也过一遍 `output.parse`。TypeScript 允许返回多余的字段，只有 `parse` 会去掉它们。
5. 旧记录认不出来时，显示一句说明，不要让整个对话打不开。
6. 开严格模式（`strict: true`）时，从发给模型的 schema 里删掉 `minimum`、`maximum` 等数值范围，把范围写进 `describe`。zod 在执行前照样检查。

**可复制的例子**

```ts
// catalog.ts：唯一的定义
export const catalog = {
  get_order: {
    description: 'Look up one order of the current customer.',
    input: z.strictObject({ orderId: z.string() }),
    output: z.object({ orderId: z.string(), totalCents: z.int() }),
  },
} satisfies Record<string, ToolSpec>

export type ToolName = keyof typeof catalog
export type ToolInput = { [N in ToolName]: z.output<(typeof catalog)[N]['input']> }
export type ToolOutput = { [N in ToolName]: z.output<(typeof catalog)[N]['output']> }

// handlers.ts 和 view.ts：少一个工具就编译不过
type Handlers = { [N in ToolName]: (input: ToolInput[N], ctx: Context) => Promise<ToolOutput[N]> }
const views: { [N in ToolName]: (event: DoneEvent<N>) => string } = { /* ... */ }

// 发给模型的 schema
z.toJSONSchema(specs[name].input, {
  io: 'input', // 有默认值的字段可以不填
  override: ({ jsonSchema }) => {
    for (const key of RANGE_KEYWORDS) delete jsonSchema[key]
  },
})
```

这是节选。完整代码见 [`catalog.ts`](../../experiments/typescript/2027-01-01-typed-tool-catalog/src/catalog.ts)、[`events.ts`](../../experiments/typescript/2027-01-01-typed-tool-catalog/src/events.ts) 和 [`tools.ts`](../../experiments/typescript/2027-01-01-typed-tool-catalog/src/tools.ts)。

**让 AI 审查时用的提示词**

```text
列出项目里每个 AI 工具的 schema、实现、界面显示和存储格式分别写在哪里。
逐个回答：只加一个工具、只改一个字段名时，编译器会在哪些地方报错，哪些地方不会。
再找出处理工具输入、工具结果和历史记录时用到的 as、any 和 default 分支，
说明数据不符合预期时用户会看到什么。先写能复现问题的测试，再修改。
```

**实测结果**：[可运行的例子](../../experiments/typescript/2027-01-01-typed-tool-catalog/README.md)中 17 项测试全部通过。测试会真的改一处代码再运行编译器：加工具、改输出字段、改输入字段，推荐写法三次都指出了实现和界面两处漏改；反例中加工具和改输出字段都能通过编译，运行后才出错。模型是按脚本执行的假模型，没有调用真实 API；提示词的效果尚未实测。

**不适用**：

- 只有一两个工具，又没有界面，直接用官方的 `betaZodTool` 更简单。但第 4 条和第 6 条仍然要注意。
- 工具来自 MCP 服务器、运行时才知道有哪些时，编译器帮不上忙，只能在运行时检查。
- 前端和服务器分开发布时，编译通过不代表线上一致。用户可能还开着旧页面，所以读取时的检查不能省。
- 例子里只有查询。会改数据的工具还要防重复执行，见[审批后只执行一次](../ai-apps/langgraph-human-approval.md)。

**来源**：[Claude 严格工具](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use)、[schema 限制](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules)、[Zod JSON Schema](https://zod.dev/json-schema)、[TypeScript 4.6：索引访问推导](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-6.html)

**最后验证**：2027-01-01，TypeScript 7.1.2，zod 4.6.7，@anthropic-ai/sdk 1.25.0，Node.js 22.23.1
