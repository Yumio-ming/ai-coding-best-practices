import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

const MAX_FILE_BYTES = 2 * 1024 * 1024

function isInside(root: string, target: string) {
  const path = relative(root, target)
  // Windows 上跨盘时 relative 会返回绝对路径，所以要多查一次。
  return path !== '' && path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)
}

/** 只能读 root 里的 .md 文件。模型给的路径都要先经过 locate。 */
export class Docs {
  readonly #root: string

  private constructor(root: string) {
    this.#root = root
  }

  static async open(dir: string) {
    return new Docs(await realpath(dir))
  }

  /** 返回真实路径；越界、不存在、不是 .md 都返回 undefined，调用方分不出是哪一种。 */
  async locate(path: string): Promise<string | undefined> {
    // 第一次检查只看字符串：越界的路径连碰都不碰（Windows 的 \\host\share 一碰就会联网）。
    const wanted = resolve(this.#root, path)
    if (!isInside(this.#root, wanted)) return undefined

    let real: string
    try {
      real = await realpath(wanted)
    } catch {
      return undefined
    }
    // 第二次检查看真实位置：防止 root 里的链接指向外面。
    if (!isInside(this.#root, real) || !real.toLowerCase().endsWith('.md')) return undefined

    const info = await stat(real)
    return info.isFile() && info.size <= MAX_FILE_BYTES ? real : undefined
  }

  async readLines(path: string): Promise<string[] | undefined> {
    const file = await this.locate(path)
    return file === undefined ? undefined : (await readFile(file, 'utf8')).split(/\r?\n/)
  }

  /** 所有可读文件的相对路径，统一用 /，顺序固定。 */
  async list(): Promise<string[]> {
    const names = await readdir(this.#root, { recursive: true })
    const readable: string[] = []
    for (const name of names.sort()) {
      if (await this.locate(join(this.#root, name))) readable.push(name.split(sep).join('/'))
    }
    return readable
  }
}
