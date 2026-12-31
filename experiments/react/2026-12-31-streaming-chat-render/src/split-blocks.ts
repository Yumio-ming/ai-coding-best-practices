import { lexer } from 'marked'

const FOOTNOTE = /^ {0,3}\[\^[^\]]+\]:/m

/** 把 Markdown 切成互不影响的块：段落、列表、代码块等。 */
export function splitBlocks(text: string): string[] {
  const tokens = lexer(text)
  // 链接定义和脚注会影响别的块，切开就失效，这时整段渲染。
  if (Object.keys(tokens.links).length > 0 || FOOTNOTE.test(text)) return [text]
  return tokens.filter((token) => token.type !== 'space').map((token) => token.raw)
}
