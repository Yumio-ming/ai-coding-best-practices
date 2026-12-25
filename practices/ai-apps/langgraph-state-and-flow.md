# LangGraph：先定好状态怎么合并、循环怎么停

**解决什么问题**：LangGraph 的流程写错时，构建和类型检查往往照样通过。结果可能是检索结果悄悄丢失、被驳回的内容照样发布，或者循环跑满上限后什么都拿不到。

**先判断要不要用图**：流程固定、一次跑完，用普通函数和 `for` 循环就够了。需要中断后恢复、等待人工确认，或分支多到需要看图时，再用 LangGraph。

**做法**

1. 逐个字段问一句：同一步里会不会有两个节点写它？会，就用 `ReducedValue` 说明怎样合并；不会，就保留默认的覆盖。
2. 汇合并行分支时用数组形式 `addEdge(['a', 'b'], 'next')`，等全部完成再往下走。
3. 一个节点只用一种出口：静态边、条件边、`Command` 三选一。
4. 循环次数写进状态，到上限就走正常的收尾节点，并保留已有成果。`recursionLimit` 只当保险。
5. 路由函数只读状态、不做副作用，单独写测试。
6. 检索和模型从参数传入，测试时换成假实现，不花钱也能测遍分支。

**可复制的例子**

```ts
const State = new StateSchema({
  question: z.string(),
  findings: new ReducedValue(
    z.array(Finding).default(() => []),
    { reducer: (left, right) => left.concat(right) },
  ),
  approved: z.boolean().default(false),
  drafts: z.number().default(0),
})

function afterReview(state: { approved: boolean; drafts: number }) {
  if (state.approved) return 'publish'
  if (state.drafts >= MAX_DRAFTS) return 'askHuman'
  return 'write'
}
```

**让 AI 审查时用的提示词**

```text
检查这个 LangGraph 图，列两张表：
1. 每个状态字段：哪些节点会写、是否可能在同一步写、有没有 reducer。
2. 每个节点：所有出口（静态边、条件边、Command），是否混用；每个循环的上限在哪一行。
有问题的，先写一个失败测试，再修复。不要用“改成串行”来消除并行写入的报错。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-25-langgraph-state-and-flow/README.md)中 13 项测试全部通过，四个反例都能复现。检索和模型是假实现，没有调用真实模型；提示词的效果尚未实测。

**不适用**：每轮都要从头开始的字段，加上持久化后不能照搬这份状态定义，原因见[笔记](../../docs/ai-apps/langgraph-state-and-flow.md)。

**来源**：[Graph API](https://docs.langchain.com/oss/javascript/langgraph/graph-api)、[使用 Graph API](https://docs.langchain.com/oss/javascript/langgraph/use-graph-api)

**最后验证**：2026-12-25，@langchain/langgraph 1.8.2
