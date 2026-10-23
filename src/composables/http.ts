import { ofetch } from 'ofetch'

export async function fetchJson <T = any> (url: string): Promise<T> {
  return await ofetch<T>(url, { headers: { Accept: 'application/json' } })
}
