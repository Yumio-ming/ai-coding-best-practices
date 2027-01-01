// 同样的需求变更，分别改在推荐写法和反例上，看编译器会不会提醒漏改的地方。
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { after, describe, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const work = path.join(root, '.changes', String(process.pid))
const tsc = path.join(root, 'node_modules/typescript/bin/tsc')
after(() => rm(work, { recursive: true, force: true }))

/** 复制 src，改一处，返回编译器报错的文件。 */
async function change(name: string, file: string, from: string, to: string) {
  const dir = path.join(work, name)
  await mkdir(dir, { recursive: true })
  await cp(path.join(root, 'src'), path.join(dir, 'src'), { recursive: true })
  const target = path.join(dir, 'src', file)
  const source = (await readFile(target, 'utf8')).replaceAll('\r\n', '\n')
  assert.ok(source.includes(from), `"${from}" not found in ${file}`)
  await writeFile(target, source.replaceAll(from, () => to))
  await writeFile(
    path.join(dir, 'tsconfig.json'),
    JSON.stringify({ extends: '../../../tsconfig.json', include: ['src'] }),
  )
  const output = await new Promise<string>((resolve, reject) =>
    execFile(process.execPath, [tsc, '-p', dir, '--pretty', 'false'], { cwd: dir }, (error, stdout, stderr) => {
      // 2 表示有类型错误。其他非 0 结果说明 tsc 本身没跑起来，不能当作“编译器发现了问题”。
      if (error && error.code !== 1 && error.code !== 2) reject(new Error(stderr || stdout, { cause: error }))
      else resolve(stdout)
    }),
  )
  const files = [...output.matchAll(/^src\/([\w-]+\.ts)\(\d+,\d+\): error/gm)].map((m) => m[1])
  return { files: [...new Set(files)].sort(), output, target }
}

const newTool = `export const catalog = {
  cancel_order: {
    description: 'Cancel an order.',
    input: z.strictObject({ orderId }),
    output: z.object({ cancelled: z.boolean() }),
  },`

// 每项都要启动一次编译器，同时跑 3 个。
describe('改需求', { concurrency: 3 }, () => {
  test('对照：没有改动时编译通过', async () => {
    const { output } = await change('none', 'catalog.ts', 'export', 'export')
    assert.equal(output, '')
  })

  test('加一个工具：实现和界面都被点名', async () => {
    const { files, output } = await change('add', 'catalog.ts', 'export const catalog = {', newTool)
    assert.deepEqual(files, ['handlers.ts', 'view.ts'], output)
  })

  test('输出字段改名：实现和界面都被点名', async () => {
    const { files, output } = await change('rename', 'catalog.ts', 'totalCents:', 'amountCents:')
    assert.deepEqual(files, ['handlers.ts', 'view.ts'], output)
  })

  test('输入字段改名：实现和界面都被点名', async () => {
    const { files, output } = await change('input', 'catalog.ts', 'limit: z', 'count: z')
    assert.deepEqual(files, ['handlers.ts', 'view.ts'], output)
  })

  test('反例：加一个工具，编译通过；运行时假装成功，界面空白', async () => {
    const { output, target } = await change(
      'naive-add',
      'naive.ts',
      'export const tools = [',
      `export const tools = [
    { name: 'cancel_order', description: 'Cancel an order.', input_schema: { type: 'object' } },`,
    )
    assert.equal(output, '')
    const naive = await import(pathToFileURL(target).href)
    assert.equal(naive.runTool('cancel_order', { orderId: 'ord_1' }), 'ok')
    assert.equal(naive.render('cancel_order', 'ok'), '')
  })

  test('反例：输出字段改名，编译通过；界面显示 $NaN', async () => {
    const { output, target } = await change('naive-rename', 'naive.ts', 'totalCents: 1250', 'amountCents: 1250')
    assert.equal(output, '')
    const naive = await import(pathToFileURL(target).href)
    assert.equal(naive.render('get_order', naive.runTool('get_order', { orderId: 'ord_1' })), 'Order ord_1: $NaN')
  })
})
