// 供 resume.test.ts 启动，再由它强行结束。
import { createClient, summarizeAll } from '../src/bulk.ts'
import { makeItems } from './fake-api.ts'

const [baseURL, path] = process.argv.slice(2) as [string, string]
await summarizeAll(createClient({ apiKey: 'test', baseURL }), makeItems(20), { path, concurrency: 3 })
