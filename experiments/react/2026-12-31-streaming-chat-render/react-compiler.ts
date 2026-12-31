import { transformAsync } from '@babel/core'
import type { Plugin } from 'vite'

/** 只用于对比：把 src 里的组件交给 React Compiler 处理。 */
export function reactCompiler(): Plugin {
  return {
    name: 'react-compiler',
    enforce: 'pre',
    async transform(code, id) {
      if (!/\/src\/.*\.tsx$/.test(id)) return
      const result = await transformAsync(code, {
        filename: id,
        babelrc: false,
        configFile: false,
        parserOpts: { plugins: ['jsx'] },
        presets: [['@babel/preset-typescript', { allExtensions: true, isTSX: true, onlyRemoveTypeImports: true }]],
        plugins: [['babel-plugin-react-compiler', { panicThreshold: 'all_errors' }]],
        sourceMaps: true,
      })
      return result?.code ? { code: result.code, map: result.map } : undefined
    },
  }
}
