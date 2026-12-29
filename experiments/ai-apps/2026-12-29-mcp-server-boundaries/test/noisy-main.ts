// 和反例一样乱写 stdout，但用推荐的 serve 启动。
import { serve } from '../src/serve.ts'
import { createNaiveServer } from '../src/pitfalls.ts'

serve(() => {
  console.log('a dependency prints a banner')
  return createNaiveServer(process.argv[2]!)
})
