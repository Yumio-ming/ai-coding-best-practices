// 反例，不要照抄。
import { createDeepAgent, type FilesystemPermission } from 'deepagents'
import { createAgent, humanInTheLoopMiddleware, modelCallLimitMiddleware } from 'langchain'
import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { BaseCheckpointSaver } from '@langchain/langgraph'
import type { Deps } from './deps.ts'
import { buildTools } from './tools.ts'

type Args = { model: BaseChatModel; deps: Deps; checkpointer: BaseCheckpointSaver }
const spec = { name: 'researcher', description: '查资料', systemPrompt: '查资料' }

/** 反例 1：审批写在 middleware 里。主 agent 会停下来问，自动添加的 general-purpose 直接发布。 */
export const approvalInMiddleware = ({ model, deps, checkpointer }: Args) =>
  createDeepAgent({
    model,
    checkpointer,
    tools: [buildTools(deps).publish],
    middleware: [humanInTheLoopMiddleware({ interruptOn: { publish: true } })],
  })

/** 反例 2：想给子 agent 多加一项审批，结果把主 agent 的审批整份替换掉了。 */
export const approvalReplaced = ({ model, deps, checkpointer }: Args) => {
  const { publish, fetchPage } = buildTools(deps)
  return createDeepAgent({
    model,
    checkpointer,
    tools: [publish, fetchPage],
    interruptOn: { publish: true },
    subagents: [{ ...spec, interruptOn: { fetch_page: true } }],
  })
}

/** 反例 3：预先编译好的子 agent，什么都不继承。 */
export const compiledSubagent = ({ model, deps, checkpointer }: Args) => {
  const { publish } = buildTools(deps)
  return createDeepAgent({
    model,
    checkpointer,
    tools: [publish],
    interruptOn: { publish: true },
    subagents: [{ ...spec, runnable: createAgent({ model, tools: [publish] }) }],
  })
}

/** 反例 4：只想限制子 agent 的写入，却顺带丢掉了主 agent 的“不许读 /internal”。 */
export const permissionsReplaced = ({ model, checkpointer }: Args) => {
  const hideInternal: FilesystemPermission = { operations: ['read', 'write'], paths: ['/internal/**'], mode: 'deny' }
  return createDeepAgent({
    model,
    checkpointer,
    permissions: [hideInternal],
    subagents: [{ ...spec, permissions: [{ operations: ['write'], paths: ['/**'], mode: 'deny' }] }],
  })
}

/** 反例 5：上限只装在主 agent 上，子 agent 不受限制。 */
export const limitOnParentOnly = ({ model, deps, checkpointer }: Args) =>
  createDeepAgent({
    model,
    checkpointer,
    tools: [buildTools(deps).fetchPage],
    middleware: [modelCallLimitMiddleware({ runLimit: 3 })],
  })
