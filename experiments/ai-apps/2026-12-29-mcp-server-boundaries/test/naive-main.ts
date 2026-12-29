import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createNaiveServer } from '../src/pitfalls.ts'

serveStdio(() => createNaiveServer(process.argv[2]!))
