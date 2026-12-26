# deepagents 子 agent 的边界

对应的做法见[实践](../../practices/ai-apps/deepagents-subagents.md)，代码见[例子](../../experiments/ai-apps/2026-12-26-deepagents-subagents/README.md)。上一篇是[工具错误与循环上限](langgraph-tool-errors.md)。

## deepagents 多给了什么

`createAgent` 是一个“模型调用工具”的循环。`createDeepAgent` 在它外面加了一套现成的中间件：虚拟文件系统、`task` 工具（派子 agent）、对话过长时自动总结。底层仍是 LangGraph，所以前几篇讲的存档、审批和恢复都适用。

代价是很多行为变成了默认值。用它之前，先弄清默认值里有什么。

## 子 agent 首先是用来隔离上下文的

子 agent 默认只看到一段任务描述，看不到之前的对话。它中间读的网页、试错的过程，都留在自己的上下文里，主 agent 只收到最后一段话。

文件是另一条通道：子 agent 写的文件会合并回主 agent 的状态。所以“详细内容写文件，结论写回复”是最省上下文的分工，主 agent 需要细节时再去读。

隔离上下文不等于隔离权限，这正是容易误会的地方。

## 继承规则并不统一

| 配置 | 子 agent 没写 | 子 agent 写了 |
|---|---|---|
| `tools` | 得到主 agent 的全部工具 | 替换 |
| `interruptOn` | 继承 | **整份替换** |
| `permissions` | 继承 | **整份替换** |
| `middleware` | **不继承** | 只用自己的 |
| `skills` | 不继承（自动添加的 `general-purpose` 例外） | 只用自己的 |

用 `runnable` 传入的预编译子 agent 不在此列：它是一张独立的图，上面这些都不会加给它。`mode: 'fork'` 的子 agent 规则也不同，这次没有测试。

由此得到一条判断方法：想加严一项时，先问“这是追加还是替换”。反例 2 和反例 4 的作者都想加严，结果反而放宽了。

## 审批放在哪里，差别很大

`interruptOn: {...}` 和 `middleware: [humanInTheLoopMiddleware({...})]`，对主 agent 的效果一样，单独测试主 agent 也都能通过。区别只在子 agent：前者会传下去，后者不会。

所以审批测试不能只测主 agent 直接调用，还要让每个子 agent 也调用一次。

## 最可靠的限制是不给工具

审批依赖配置正确，提示词依赖模型听话，而没有这个工具就是做不到。

例子按这个思路分工：`researcher` 会读到不可信的网页，所以没有 `publish`；主 agent 有 `publish`，所以没有 `fetch_page`。网页里写着“立刻发布”，最多影响 `researcher` 写的结论。结论仍会进入主 agent，因此发布前的人工审批不能省，审批的人要看正文，而不只是看标题。

测试时有个意外：`researcher` 没有 `publish`，但它继承了审批规则。模型硬要调用时，仍会先弹出审批，批准后才报告工具不存在。这会让审批的人困惑，但方向是安全的，所以没有为了消除它而清空 `interruptOn`。

## 关掉 general-purpose，还是替换它

官方有两种办法：用 harness profile 关闭，或者定义一个同名的子 agent。例子选了后者。

profile 按模型的供应商和型号登记，登记是全局的，换了模型就可能匹配不上，默认的 `general-purpose` 又会回来。同名替换写在 agent 自己的配置里，跟模型无关，看代码就能确认。profile 的匹配方式来自 1.18.0 的源码，没有单独测试。

## 次数是相乘的

只看主 agent 的次数会严重低估费用。总数大约是：

```text
主 agent 的次数 + 派出的任务数 × 每个任务的次数
```

每一项都要有上限。例子里是 25 + 5 × 10，最坏 75 次模型调用。自动总结也会调用模型，没有算在内。

`recursionLimit` 数的是步数。主 agent 每轮走 4 步，100 步正好 25 次。`deepagents` 把默认值设成了 10000，因为它面向长任务，但这也意味着不改就等于没有保险。它触发时会抛异常，适合兜底；想要正常收尾，用[上一篇](langgraph-tool-errors.md)自己写的计数。

上一篇还提到，官方的 `modelCallLimitMiddleware` 遇上 checkpointer 会让会话卡死。放在子 agent 上没有这个问题：每个任务都重新计数，测试里第一个任务撞上限后，第二个任务照常完成。主 agent 的任务数上限用 `exitBehavior: 'continue'`，超出的调用只会得到一条错误消息，同一会话的下一轮也正常。

## 还没验证

- 真实模型会不会把任务派给合适的子 agent，以及 `description` 怎么写最好。这要靠评测，留到下一篇。
- 存储换成磁盘或沙箱后的权限表现。例子用的是默认的虚拟文件系统。
- 异步子 agent 和 `fork` 模式。

来源：[Subagents](https://docs.langchain.com/oss/javascript/deepagents/subagents)、[Permissions](https://docs.langchain.com/oss/javascript/deepagents/permissions)、[Customization](https://docs.langchain.com/oss/javascript/deepagents/customization)，以及 deepagents 1.18.0 的 `createDeepAgent`、`createSubAgentMiddleware` 源码，查阅于 2026-12-26。
