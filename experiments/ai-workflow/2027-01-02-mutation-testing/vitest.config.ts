import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['specs/refund.spec.ts', 'specs/gate.spec.ts'] } })
