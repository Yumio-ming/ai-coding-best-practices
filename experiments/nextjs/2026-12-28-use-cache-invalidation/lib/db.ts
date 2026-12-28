export type Product = { id: string; name: string }

// 真实项目换成数据库。这里走 HTTP，方便测试记录读取次数，也让两个实例共用同一份数据。
const base = () => {
  const url = process.env.DB_URL
  if (!url) throw new Error('缺少 DB_URL')
  return url
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(base() + path, init)
  if (!response.ok) throw new Error(`数据库返回 ${response.status}`)
  return response.json() as Promise<T>
}

export const readProducts = () => request<Product[]>('/products')
export const readProduct = (id: string) => request<Product>(`/products/${encodeURIComponent(id)}`)
export const writeName = (id: string, name: string) =>
  request<Product>(`/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ name }) })
