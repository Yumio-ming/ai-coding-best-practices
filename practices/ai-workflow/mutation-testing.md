# 变异测试：检查 AI 写的测试有没有用

**解决什么问题**：让 AI 补测试，很快就能全绿，覆盖率 100%。但覆盖率只说明代码被执行过，不说明结果被检查过。例子里的弱测试覆盖率是 100%，把“超过 30 天不能退款”整段删掉，测试照样通过。

变异测试的办法是：工具故意改坏代码，每次只改一处，再跑测试。测试没失败，就说明这里没人看着。

**做法**

1. 只对重要的逻辑运行：金额、权限、状态流转。不必覆盖全项目。
2. 期望值从需求里来，不从代码的输出里抄。每条规则测边界两侧，例如第 30 天和第 31 天。
3. 把漏掉的改动交给 AI 补测试，不许它改业务代码和 Stryker 配置。
4. 用脚本检查报告，不只看分数。没抓到的、没写理由就忽略的、一处都没测的，都算失败。
5. 确实不影响结果的改动，用注释忽略，写清理由，由人来看。
6. 日常用 `--incremental` 加快速度；改了测试辅助函数、依赖或配置后，加 `--force` 重跑。

**可复制的例子**

```bash
pnpm add -D @stryker-mutator/core @stryker-mutator/vitest-runner @stryker-mutator/typescript-checker
```

```json
{
  "plugins": ["@stryker-mutator/vitest-runner", "@stryker-mutator/typescript-checker"],
  "testRunner": "vitest",
  "checkers": ["typescript"],
  "mutate": ["src/refund.ts"],
  "concurrency": 2,
  "reporters": ["json"],
  "jsonReporter": { "fileName": "reports/mutation.json" }
}
```

存为 `stryker.config.json`。用 pnpm 时要写 `plugins`，否则 Stryker 找不到插件。

```ts
// 弱：执行了代码，没检查结果
expect(refund({ ...order, daysSinceDelivery: 90 }, 1_000)).toHaveProperty('ok')

// 推荐：边界两侧，检查完整结果
expect(refund({ ...order, daysSinceDelivery: 30 }, 1_000)).toEqual({ ok: true, cents: 1_000 })
expect(refund({ ...order, daysSinceDelivery: 31 }, 1_000)).toEqual({ ok: false, reason: 'too-late' })
```

```bash
pnpm stryker run && node scripts/gate.ts reports/mutation.json
```

检查脚本可以直接复制：[`src/gate.ts`](../../experiments/ai-workflow/2027-01-02-mutation-testing/src/gate.ts) 和 [`scripts/gate.ts`](../../experiments/ai-workflow/2027-01-02-mutation-testing/scripts/gate.ts)。

**交给 AI 时用的提示词**

```text
下面是变异测试的结果：每一项都是改坏了代码、测试却没有失败的地方。
逐项说明它对应哪条业务规则，再补一个能抓住它的测试。期望值要从需求推出，并注明依据；
需求没写清楚的，列出来问我，不要照抄代码现在的输出。
只能改测试文件。不许改业务代码和 Stryker 配置，不许加 Stryker disable 注释。
你认为某项改动不影响任何结果，就说明理由，由我决定。
```

**实测结果**：[可运行的例子](../../experiments/ai-workflow/2027-01-02-mutation-testing/README.md)中 27 项测试全部通过。弱测试在 21 处有效改动中只抓住 11 处，推荐的测试全部抓住。两组测试都是为例子手写的，没有调用 AI；提示词的效果尚未实测。

**不适用**：

- 它找不出需求理解错误。代码错了，期望值又照着代码写，照样是满分。例子里复现了这种情况。
- 界面样式、简单的转发代码收益很低。
- 测试很慢或时好时坏时，先修测试。每处改动都要再跑一遍相关测试。
- 不要追求全项目 100%。分数变成指标后，AI 和人都会去凑分数。

**来源**：[StrykerJS 配置](https://stryker-mutator.io/docs/stryker-js/configuration/)、[Vitest 插件](https://stryker-mutator.io/docs/stryker-js/vitest-runner/)、[TypeScript 检查](https://stryker-mutator.io/docs/stryker-js/typescript-checker/)、[增量模式](https://stryker-mutator.io/docs/stryker-js/incremental/)、[忽略改动](https://stryker-mutator.io/docs/stryker-js/disable-mutants/)

**最后验证**：2027-01-02，StrykerJS 10.3.0，Vitest 5.1.2，TypeScript 7.1.2，Node.js 22.23.1
