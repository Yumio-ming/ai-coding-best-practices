import { createHash, timingSafeEqual } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { tagsAffectedBy } from '../../../lib/products.ts'

const hash = (value: string) => createHash('sha256').update(value).digest()

/** 别的系统改了数据后来通知。这里不能用 updateTag，用 expire: 0 达到立即过期。 */
export async function POST(request: Request) {
  const secret = process.env.WEBHOOK_SECRET
  const given = request.headers.get('x-webhook-secret') ?? ''
  if (!secret || !timingSafeEqual(hash(given), hash(secret))) return new Response(null, { status: 401 })

  const body: unknown = await request.json().catch(() => null)
  const id = body && typeof body === 'object' && 'id' in body ? body.id : null
  if (typeof id !== 'string' || !id) return new Response(null, { status: 400 })

  for (const tag of tagsAffectedBy(id)) revalidateTag(tag, { expire: 0 })
  return new Response(null, { status: 204 })
}
