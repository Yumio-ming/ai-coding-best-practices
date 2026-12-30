'use server'

import { saveAlways } from '@/lib/store'
import { readTicket, type FieldErrors } from '@/lib/ticket'

export type NaiveState = { savedId?: number; errors?: FieldErrors }

export async function createNaive(_: NaiveState, formData: FormData): Promise<NaiveState> {
  const { ticket, errors } = readTicket(formData)
  if (errors) return { errors }
  return { savedId: await saveAlways(ticket) }
}
