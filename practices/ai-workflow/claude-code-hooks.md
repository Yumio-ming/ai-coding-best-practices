# Claude Code hooks：保护文件，没通过检查不许结束

**解决什么问题**：`CLAUDE.md` 里写“不要改 CI 配置”“改完要跑测试”，AI 仍可能忘记。hooks 是由 Claude Code 执行的脚本，不靠 AI 自觉。但写错了会悄悄失效，看起来有保护，其实没有。

**做法**

1. 用 `PreToolUse` 保护文件：拦截必须用退出码 2。抛错的退出码是 1，Claude Code 会照常写入。
2. 给它加上 `"onFailure": "block"`，脚本丢失、崩溃或超时时也会拦住。
3. 比较路径前，先把反斜杠换成正斜杠，再转成小写。
4. 用 `Stop` 跑检查：没通过就把输出交给 AI，让它继续修。
5. 自己限制拦截次数，例如 3 次。超过后放行，并明确告诉用户“没有通过”。
6. 检查命令的超时要短于钩子的超时。钩子一旦超时，结果会被丢弃，AI 照常结束。
7. 结束前对比整个工作区，找出用命令改掉的受保护文件。`PreToolUse` 只看得到编辑工具。

**可复制的例子**

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Edit|Write|NotebookEdit",
      "hooks": [{
        "type": "command",
        "command": "node",
        "args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/protect-files.mts"],
        "timeout": 10,
        "onFailure": "block"
      }]
    }]
  }
}
```

```ts
// .claude/hooks/protect-files.mts，Node.js 22.18 以上可以直接运行
import { isProtected, readInput } from './shared.mts'

const { tool_input } = await readInput()
const path = tool_input?.file_path ?? tool_input?.notebook_path
if (typeof path !== 'string') throw new Error('Hook input has no file path')
if (isProtected(path)) {
  console.error(`${path} is protected. Do not change it by other means. Tell the user what you wanted to change and why.`)
  process.exitCode = 2
}
```

整套可以直接复制：[`template/.claude`](../../experiments/ai-workflow/2026-12-29-claude-code-hooks/template/.claude/settings.json)，结束前的检查见 [`check-before-stop.mts`](../../experiments/ai-workflow/2026-12-29-claude-code-hooks/template/.claude/hooks/check-before-stop.mts)。

**让 AI 审查时用的提示词**

```text
检查 .claude/settings.json 里的每个 hook，逐个回答：脚本不存在、抛错、超时时，
操作是被拦住还是照常进行；Windows 路径能不能匹配；Stop hook 最多会拦几次，
放行时用户能不能看到检查没有通过。不确定的，先写一个测试再下结论。
```

**实测结果**：[可运行的例子](../../experiments/ai-workflow/2026-12-29-claude-code-hooks/README.md)中，15 项脚本测试和 8 项端到端测试全部通过。端到端测试用的是真实的 Claude Code 和假的 API。反例里，退出码 1 没能阻止写入；一直拦的写法连拦 12 次，用完回合数才停。模型的回答是写好的剧本，真实模型看到提示后修得好不好，没有测。提示词的效果也没有测。

**不适用**：hooks 不是安全边界。AI 能运行命令时，仍可能读到或改掉文件，结束时才会发现；被 git 忽略的文件（例如 `.env`）用命令改了也发现不了。真正的机密要靠权限规则、沙箱，或者不放在这台机器上。检查要跑好几分钟的项目，`Stop` 里只放快的部分，完整的交给 CI。

**来源**：[Claude Code：Hooks 参考](https://code.claude.com/docs/en/hooks)、[Hooks 指南](https://code.claude.com/docs/en/hooks-guide)

**最后验证**：2026-12-29，Claude Code 2.1.358，Node.js 22.23.1，Windows 11
