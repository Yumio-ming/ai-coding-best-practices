import 'server-only'
import { cookies } from 'next/headers'

/** 仅供演示：明文 cookie 可以伪造。真实项目用经过签名校验的会话。 */
export async function getUserId(): Promise<string | null> {
  const user = (await cookies()).get('demo-user')?.value
  return user === 'alice' || user === 'bob' ? user : null
}
