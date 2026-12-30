import { getFilm, searchFilms } from '../../../lib/tmdb'
import { supabase } from '../../../lib/supabase'

export async function GET(request: Request) {
  const client = supabase()
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if (!client || !token || !(await client.auth.getUser(token)).data.user) {
    return Response.json({ error: 'Please sign in to search films.' }, { status: 401 })
  }
  const params = new URL(request.url).searchParams
  const id = params.get('id')
  if (id !== null && (!/^\d{1,9}$/.test(id) || Number(id) === 0)) {
    return Response.json({ error: 'Invalid film ID.' }, { status: 400 })
  }
  try {
    return Response.json(id ? await getFilm(Number(id)) : await searchFilms((params.get('q') ?? '').slice(0, 150)))
  } catch (error) {
    const message = error instanceof Error && (error.message.startsWith('TMDB') || error.message.startsWith('Film search'))
      ? error.message : 'Film information is temporarily unavailable.'
    return Response.json({ error: message }, { status: 503 })
  }
}
