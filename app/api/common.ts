export function response(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': process.env.PAGES_ORIGIN || 'https://heitorleite.github.io',
    },
  })
}
export const fail = (message: string, status = 400) => response({ error: message }, status)
export const bounded = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(12000), cache: 'no-store' })
