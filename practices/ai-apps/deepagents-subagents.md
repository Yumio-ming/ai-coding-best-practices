# deepagents：给每个子 agent 单独划定工具、审批和上限

**解决什么问题**：主 agent 设好了审批和次数上限，任务交给子 agent 之后却可能失效：未经批准就对外发布，读到不该读的文件，或者一直调用模型停不下来。

**做法**

1. 每个子 agent 都写明 `tools`。省略时，它会得到主 agent 的全部工具。
2. 读外部内容的 agent 不给对外操作的工具；能对外操作的 agent 不直接读外部内容。
3. 自己定义一个 `general-purpose`。不写的话，deepagents 会自动加一个，带着主 agent 的全部工具。
4. 审批用 `createDeepAgent` 的 `interruptOn`，不要自己把 `humanInTheLoopMiddleware` 放进 `middleware`，后者不会传给子 agent。
5. 子 agent 尽量不写自己的 `interruptOn`。一写就整份替换主 agent 的规则，要把原有的审批项一起抄上。
6. `permissions` 也是整份替换。把公共禁令提成常量，每份规则都带上，最后用一条 `deny` 兜底，因为没有规则匹配时默认放行。
7. 上限分三处设：每个子 agent 的模型调用次数、主 agent 派出任务的次数、主 agent 的 `recursionLimit`（默认 10000 步）。
8. 子 agent 把详细内容写进文件，只回复路径和简短结论。

**可复制的例子**

```ts
const hideInternal = { operations: ['read', 'write'], paths: ['/internal/**'], mode: 'deny' }
const writeOnly = (dir) => [
  hideInternal,
  { operations: ['write'], paths: [`${dir}/**`], mode: 'allow' },
  { operations: ['write'], paths: ['/**'], mode: 'deny' },
]
const capped = () => [modelCallLimitMiddleware({ runLimit: 10, exitBehavior: 'end' })]

createDeepAgent({
  model,
  tools: [publish],
  interruptOn: { publish: { allowedDecisions: ['approve', 'reject'] } },
  permissions: writeOnly('/drafts'),
  subagents: [
    { name: 'researcher', description, systemPrompt, tools: [fetchPage], permissions: writeOnly('/notes'), middleware: capped() },
    { name: 'general-purpose', description, systemPrompt, tools: [], permissions: readOnly, middleware: capped() },
  ],
  middleware: [toolCallLimitMiddleware({ toolName: 'task', runLimit: 5, exitBehavior: 'continue' })],
  checkpointer,
}).withConfig({ recursionLimit: 100 })
```

这里省略了类型和部分定义，完整代码见例子里的 `src/agent.ts`。

**让 AI 审查时用的提示词**

```text
检查这个 deepagents 项目，为主 agent 和每个子 agent（包括自动添加的 general-purpose）各列一行：
1. 实际拿到哪些工具？哪些是省略 tools 后继承来的？
2. 每个有副作用的工具，从这个 agent 调用时会不会停下来等审批？依据是哪一行？
3. 文件权限是继承的还是替换的？替换后少了哪几条禁令？
4. 一次提问最多调用多少次模型？按“主 agent 次数 + 任务数 × 每个任务的次数”算出来。
每个有问题的格子先写一个失败测试，再修复。
```

**实测结果**：[可运行的例子](../../experiments/ai-apps/2026-12-26-deepagents-subagents/README.md)中 14 项测试全部通过，五个反例都能复现。例子里主 agent 最多调用 25 次模型，子 agent 合计最多 5 × 10 次。模型、网页和发布服务都是假实现；真实模型的任务分派质量、审查提示词的效果，都尚未实测。

**不适用**：一两步就能做完的任务，直接用 `createAgent`，不需要子 agent。`permissions` 只管内置的文件工具，管不到自定义工具、MCP 工具和 `execute` 命令；需要执行命令时要靠沙箱隔离。

**来源**：[Subagents](https://docs.langchain.com/oss/javascript/deepagents/subagents)、[Permissions](https://docs.langchain.com/oss/javascript/deepagents/permissions)、[Human-in-the-loop](https://docs.langchain.com/oss/javascript/deepagents/human-in-the-loop)、[Customization](https://docs.langchain.com/oss/javascript/deepagents/customization)

**最后验证**：2026-12-26，deepagents 1.18.0，langchain 1.6.14
