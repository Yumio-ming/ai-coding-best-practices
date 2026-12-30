import { connection } from 'next/server'
import { listTickets } from '@/lib/store'

export default async function Page() {
  await connection()
  const tickets = await listTickets()
  return (
    <ul>
      {tickets.map((ticket) => (
        <li key={ticket.id}>{[ticket.title, ticket.category, ticket.details].join(' | ')}</li>
      ))}
    </ul>
  )
}
