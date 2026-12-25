// 由 crash.test.ts 作为独立进程启动：worker.ts <目录> <图> <动作>
import { join } from 'node:path'
import { decide, pendingApproval } from '../src/approvals.ts'
import { buildGraph } from '../src/graph.ts'
import { randomKey } from '../src/pitfalls.ts'
import { fakeDeps, fakePayments, request, thread } from './fakes.ts'
import { FileSaver } from './file-saver.ts'

const [dir = '', kind, action] = process.argv.slice(2)
const { deps } = fakeDeps([80], fakePayments(80, join(dir, 'payments.json')))
const saver = new FileSaver(join(dir, 'checkpoints.bin'))

if (action?.endsWith('-crash')) {
  const refund = deps.refund
  deps.refund = async (input) => {
    await refund(input)
    process.exit(9) // 钱已经退了，节点还没来得及返回
  }
}

if (kind === 'random') {
  await randomKey(deps, saver).invoke(action === 'continue' ? null : request, thread)
} else {
  const graph = buildGraph(deps, saver)
  if (action === 'start') await graph.invoke(request, thread)
  if (action === 'approve-crash') {
    const pending = await pendingApproval(graph, 'r1')
    await decide(graph, 'r1', pending!.id, { approved: true, by: '主管' })
  }
  // 传 null：不给新输入，从最后一个存档接着跑。
  if (action === 'continue') console.log((await graph.invoke(null, thread)).status)
}
