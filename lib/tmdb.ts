import type { Film, Language } from './films'

type Movie = {
  id: number; title: string; original_title: string; release_date?: string
  poster_path: string | null; backdrop_path: string | null; overview: string
  genres?: { name: string }[]
  credits?: { crew: { job: string; name: string }[]; cast: { name: string; character: string }[] }
}
type Video = { site: string; key: string; iso_639_1: string; type: string; official: boolean }

async function tmdb<T>(path: string, params: Record<string, string>) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN
  if (!token) throw new Error('Film search is unavailable until a TMDB token is configured.')
  const response = await fetch('https://api.themoviedb.org/3' + path + '?' + new URLSearchParams(params), {
    headers: { Authorization: 'Bearer ' + token }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error('TMDB could not load film information. Try again shortly.')
  return response.json() as Promise<T>
}

function film(movie: Movie): Film {
  return {
    id: movie.id, title: movie.title, originalTitle: movie.original_title,
    year: movie.release_date?.slice(0, 4) ?? '', poster: movie.poster_path, backdrop: movie.backdrop_path,
    overview: movie.overview, genres: movie.genres?.map(genre => genre.name) ?? [],
    directors: [...new Set(movie.credits?.crew.filter(person => person.job === 'Director').map(person => person.name))],
    cast: movie.credits?.cast.slice(0, 12).map(({ name, character }) => ({ name, character })) ?? [],
    trailers: {},
  }
}

export async function searchFilms(query: string) {
  if (!query.trim()) return []
  const result = await tmdb<{results: Movie[]}>('/search/movie', { query, language: 'en-US', include_adult: 'false' })
  return result.results.map(film)
}

export async function getFilm(id: number) {
  const path = '/movie/' + id
  const [movie, ...videos] = await Promise.all([
    tmdb<Movie>(path, { language: 'en-US', append_to_response: 'credits' }),
    ...['en-US', 'en-GB', 'de-DE'].map(language => tmdb<{ results: Video[] }>(path + '/videos', { language }).catch(() => ({ results: [] }))),
  ]) as [Movie, ...{results: Video[]}[]]
  const result = film(movie)
  for (const language of ['en', 'de'] as Language[]) {
    const candidates = videos.flatMap(group => group.results)
      .filter(video => video.iso_639_1 === language && video.type === 'Trailer' &&
        ((video.site === 'YouTube' && /^[\w-]{11}$/.test(video.key)) || (video.site === 'Vimeo' && /^\d+$/.test(video.key))))
      .sort((a, b) => Number(b.official) - Number(a.official))
    const video = candidates[0]
    if (video) result.trailers[language] = video.site === 'YouTube' ? 'https://www.youtube.com/watch?v=' + video.key : 'https://vimeo.com/' + video.key
  }
  return result
}
