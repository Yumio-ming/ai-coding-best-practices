export function readForm(formData: FormData) {
  const id = formData.get('id')
  const name = formData.get('name')
  if (typeof id !== 'string' || !id) throw new Error('缺少 id')
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('名称不正确')
  return { id, name: name.trim() }
}
