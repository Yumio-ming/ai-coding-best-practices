import { connection } from 'next/server'
import { TicketForm } from './ticket-form'

export default async function Page() {
  // 必须每次请求都生成。没有这一行，编号会在构建时写死，所有人共用一个。
  await connection()
  return <TicketForm requestKey={crypto.randomUUID()} />
}
