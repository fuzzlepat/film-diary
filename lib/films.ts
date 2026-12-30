export type Language = 'en' | 'de'
export type Trailers = Partial<Record<Language, string>>
export type Film = {
  id: number
  title: string
  originalTitle: string
  year: string
  poster: string | null
  backdrop: string | null
  overview: string
  genres: string[]
  directors: string[]
  cast: { name: string; character: string }[]
  trailers: Trailers
}
export type Viewing = { id: string; film: Film; watched_on: string; rating: number; review: string }
export type ListItem = { film: Film; recommendation: string }
export type FilmList = { id: string; title: string; description: string; items: ListItem[]; share_token: string | null }
export type SharedList = Pick<FilmList, 'title' | 'description' | 'items'>
export type DiaryData = { viewings: Viewing[]; lists: FilmList[]; trailers: { film_id: number; links: Trailers }[] }

export function trailerUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export function trailerEmbed(value: string) {
  const safe = trailerUrl(value)
  if (!safe) return null
  const url = new URL(safe)
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(url.hostname)) {
    const video = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1]
    return video ? 'https://player.vimeo.com/video/' + video : null
  }
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
      ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1] : null
  return id && /^[\w-]{11}$/.test(id) ? 'https://www.youtube-nocookie.com/embed/' + id : null
}

export function posterUrl(path: string | null, backdrop = false) {
  return path && /^\/[\w.-]+$/.test(path) ? 'https://image.tmdb.org/t/p/' + (backdrop ? 'w1280' : 'w342') + path : null
}

export function diaryEntries(viewings: Viewing[], query: string, genre: string, sort: string) {
  const title = query.trim().toLowerCase()
  return viewings.filter(({ film }) =>
    (film.title + ' ' + film.originalTitle).toLowerCase().includes(title) && (!genre || film.genres.includes(genre)))
    .sort((a, b) => {
      if (sort === 'title') return a.film.title.localeCompare(b.film.title)
      if (sort === 'rating' && a.rating !== b.rating) return b.rating - a.rating
      return b.watched_on.localeCompare(a.watched_on)
    })
}
