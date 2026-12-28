import { updateTag } from 'next/cache'

/** 反例：updateTag 只能在 Server Action 里用。类型检查和构建都不会提醒。 */
export async function POST() {
  updateTag('products')
  return new Response(null, { status: 204 })
}
