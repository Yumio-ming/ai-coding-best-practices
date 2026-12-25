# LangGraph：等人确认之后，只执行一次、只执行批准过的内容

**解决什么问题**：给 AI 的操作加上人工确认后，仍可能出错：人批准了 80 元，实际退了 300 元；崩溃恢复后退了两次；主管多点一下，连财务的审批也过了。这些情况都不报错。

**做法**

1. 分成三个节点：模型提议、人工审批、执行。审批节点里只调用 `interrupt()`，前面不放模型调用和副作用。
2. 执行时只用存档里的内容，不再问模型。
3. 恢复时带上中断 ID：`resume: { [approvalId]: decision }`，并先确认这个 ID 仍在等待。
4. 幂等键由已存档的业务编号得出，例如 `refund:${requestId}`，不要在执行节点里随机生成。支付服务也必须支持幂等键。
5. 执行前先按幂等键查自己是否做过，再检查外部数据有没有变。
6. 不用 `try/catch` 包住 `interrupt()`。
7. 用 `responseSchema` 校验审批内容；审批人的身份和权限由服务端检查。
8. 生产环境用能持久保存的 checkpointer。`MemorySaver` 重启后全部丢失。

**可复制的例子**

```ts
// 审批节点：只等人
const { approved, by } = interrupt(ask, { responseSchema: Decision })
return { approved, approvers: [by] }

// 执行节点：键来自存档，先查自己，再查外部
const key = `refund:${s.requestId}`
if (!(await deps.findRefund(key))) {
  if ((await deps.refundable(s.orderId)) < s.amount) return { status: 'order_changed' }
  await deps.refund({ orderId: s.orderId, amount: s.amount, key })
}
return { status: 'refunded' }

// 提交审批：只回答这一道
if (pending?.id !== approvalId) return { ok: false, reason: 'not_pending' }
await graph.invoke(new Command({ resume: { [approvalId]: decision } }), thread)

// 崩溃后接着跑：不传新输入
await graph.invoke(null, thread)
```

**让 AI 审查时用的提示词**

```text
检查这个 LangGraph 图里每个 interrupt() 和每个有副作用的节点：
1. interrupt() 所在节点从头重跑一遍，会重复做什么？展示给人的内容会不会变？
2. 有没有 try/catch 包住 interrupt()？
3. 恢复时有没有带中断 ID？重复提交会不会落到下一道审批？
4. 副作用成功后、节点返回前进程崩溃，重跑会怎样？幂等键从哪里来？
每个问题先写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-25-langgraph-human-approval/README.md)中 12 项测试全部通过，四个反例都能复现；重启和崩溃用独立进程中途退出来模拟。模型和支付服务是假实现；官方的数据库 checkpointer 和提示词的效果尚未实测。

**不适用**：操作可以轻易撤销、出错代价很小时，不必加审批。外部服务既不支持幂等键，也查不到操作记录时，这套做法保证不了只执行一次，应转人工核对。

**来源**：[Interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts)、[Fault tolerance](https://docs.langchain.com/oss/javascript/langgraph/fault-tolerance)、[Checkpointers](https://docs.langchain.com/oss/javascript/langgraph/checkpointers)

**最后验证**：2026-12-25，@langchain/langgraph 1.8.2
