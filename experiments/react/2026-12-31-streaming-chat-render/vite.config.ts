import { defineConfig } from 'vitest/config'
import { reactCompiler } from './react-compiler.ts'

const test = { environment: 'happy-dom' }

export default defineConfig({
  test: {
    // 同一批测试跑两遍：不开和开启 React Compiler。
    projects: [
      { define: { __COMPILER__: false }, test: { ...test, name: 'plain' } },
      { define: { __COMPILER__: true }, plugins: [reactCompiler()], test: { ...test, name: 'compiler' } },
    ],
  },
})
