import { Suspense } from 'react'
import { getProduct } from '../../../lib/products.ts'
import { rename } from '../../actions.ts'
import { renameDetailOnly, renameForgotten, renameStale } from '../../pitfalls.ts'

type Props = { params: Promise<{ id: string }> }

const forms = { rename, renameForgotten, renameStale, renameDetailOnly }

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<p>加载中…</p>}>
      <Detail params={params} />
    </Suspense>
  )
}

async function Detail({ params }: Props) {
  const { id, name } = await getProduct((await params).id)
  return (
    <main>
      <h1 data-id={id} data-name={name}>{name}</h1>
      {Object.entries(forms).map(([label, action]) => (
        <form key={label} action={action} data-form={label}>
          <input type="hidden" name="id" value={id} />
          <input name="name" defaultValue={name} aria-label={`新名称（${label}）`} />
          <button>{label}</button>
        </form>
      ))}
    </main>
  )
}
