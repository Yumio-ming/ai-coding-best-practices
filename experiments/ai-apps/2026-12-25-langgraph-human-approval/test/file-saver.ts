import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { deserialize, serialize } from 'node:v8'
import { MemorySaver } from '@langchain/langgraph'

/** 仅供测试：把 MemorySaver 的内容写进文件，好让另一个进程接着跑。生产请用官方的 PostgresSaver 等。 */
export class FileSaver extends MemorySaver {
  readonly file: string

  constructor(file: string) {
    super()
    this.file = file
    if (existsSync(file)) Object.assign(this, deserialize(readFileSync(file)))
  }

  #save() {
    writeFileSync(this.file, serialize({ storage: this.storage, writes: this.writes }))
  }

  override async put(...args: Parameters<MemorySaver['put']>) {
    const config = await super.put(...args)
    this.#save()
    return config
  }

  override async putWrites(...args: Parameters<MemorySaver['putWrites']>) {
    await super.putWrites(...args)
    this.#save()
  }
}
