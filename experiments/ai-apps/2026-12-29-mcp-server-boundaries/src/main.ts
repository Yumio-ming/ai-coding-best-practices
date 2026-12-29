import { Docs } from './docs.ts'
import { serve } from './serve.ts'
import { createServer } from './server.ts'

const dir = process.argv[2]
if (!dir) {
  console.error('Usage: node dist/main.js <docs-directory>')
  process.exit(1)
}

const docs = await Docs.open(dir)
serve(() => createServer(docs))
console.error('docs server is ready')
