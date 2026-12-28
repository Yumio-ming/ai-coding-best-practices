import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { listProducts } from '../lib/products.ts'

export default function Page() {
  return (
    <Suspense fallback={<p>加载中…</p>}>
      <List />
    </Suspense>
  )
}

async function List() {
  await connection() // 构建时没有数据库，等到有请求再读
  const products = await listProducts()
  return (
    <ul>
      {products.map(({ id, name }) => (
        <li key={id} data-id={id} data-name={name}>
          <Link href={`/products/${id}`}>{name}</Link>
        </li>
      ))}
    </ul>
  )
}
