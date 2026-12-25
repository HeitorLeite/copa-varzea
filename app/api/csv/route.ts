import { parseCSV } from '../../../src/import'
import { response, fail } from '../common'
export async function POST(req: Request) {
  if (Number(req.headers.get('content-length')) > 5000000) return fail('Envie até 5 MB.', 413)
  try {
    const raw = await req.text()
    if (raw.length > 5000000) return fail('CSV muito grande.', 413)
    return response({ tracks: parseCSV(raw) })
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'CSV inválido.')
  }
}
