# LangGraph：评测 agent，看结果，多跑几次

**解决什么问题**：改了提示词或换了模型，不知道 agent 变好还是变坏；或者评测全部通过，上线后却发现它说退了款其实没退，或多退了一笔。

**做法**

1. 检查跑完之后的数据，例如到底退了哪些订单。不要只看最后一句话，也不要要求固定的步骤。
2. 再核对“说的”和“做的”是否一致，例如回答里的退款单号是否真的存在。能用代码核对的，就不请另一个模型打分。
3. 正反两面的用例都要有：该退的，和不该退的。
4. 每个用例跑多次，每次都用全新的数据。
5. 严重错误（多退钱、越权、误删）单独统计，出现一次就不放行；其他错误看通过率。
6. 结论分三种：通过、不通过、作废。只有认得出的模型服务故障才算作废；死循环和代码异常算 agent 失败。
7. 保留每次试验的完整消息。分数变化时先读几份失败记录，确认是 agent 错了，不是评测写错了。

**可复制的例子**

```ts
const report = await runSuite({
  cases, // { id, question, refunds: ['o1'] }，refunds 为空表示不该退
  trials: 20,
  minPassRate: 0.8,
  run: (world, testCase) => runRefundAgent(model, world, testCase.question),
})
if (report.verdict !== 'pass') {
  for (const t of report.trials) if (t.status !== 'pass') console.error(t.caseId, t.status, t.problems)
  process.exitCode = 1
}
```

`runSuite` 是自己写的，见例子里的 `src/suite.ts`。接真实模型时，要把限流、过载、断网这几类错误转成 `InfraError`。

**跑多少次**

| 次数，且全部通过 | 真实失败率仍可能高达（95% 置信） |
|---|---|
| 1 | 95% |
| 5 | 45% |
| 20 | 14% |
| 59 | 5% |

平时改提示词，跑 5 次左右找明显的问题；上线前，对碰钱、碰权限的用例多跑。

**让 AI 审查时用的提示词**

```text
检查这套 agent 评测：
1. 如果 agent 什么都没做，只回答“已完成”，哪个检查会失败？
2. 如果 agent 做对了，但多做了一件不该做的事，哪个检查会失败？
3. 如果 agent 对所有请求都执行操作，哪个用例会失败？
4. 两次试验之间共用了哪些数据、缓存或会话？
5. 模型服务断开、用例列表为空时，结论是什么？
每个问题先写一个有这种毛病的假 agent，确认评测能把它拦下。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-27-langgraph-evals/README.md)中 16 项测试全部通过，反例都能复现。两个 agent 都是 20 次错 1 次，漏退的放行，多退的被拦下。模型由脚本模拟，只证明评测能抓住错误，不代表任何真实模型的水平；审查提示词的效果也尚未实测。

**不适用**：回答的语气、是否讲清楚了，这类没有标准答案的内容需要人工或模型打分。步骤本身就是要求时（例如必须先核实身份），应写进工具代码强制执行，再用 `strict` 或自己写的检查来验证。

**来源**：[Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)、[LangChain Evals](https://docs.langchain.com/oss/javascript/langchain/test/evals)、[agentevals](https://github.com/langchain-ai/agentevals)

**最后验证**：2026-12-27，langchain 1.6.14，@langchain/langgraph 1.8.2，agentevals 0.0.7
