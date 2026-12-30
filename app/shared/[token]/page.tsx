import Link from 'next/link'
import type { Metadata } from 'next'
import { Film, Clapperboard } from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import { posterUrl, trailerUrl, type SharedList } from '../../../lib/films'
import { Credits } from '../../credits'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Shared list · Film Diary', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const client = supabase()
  const result = client && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)
    ? await client.rpc('shared_film_list', { token }) : null
  const list = result?.data as SharedList | null
  return <>
    <header className="top"><div className="top-inner"><Link href="/" className="brand"><Clapperboard /> Film Diary</Link></div></header>
    <main>
      <section className="intro"><p className="eyebrow">Shared film list</p><h1>{list?.title ?? 'List unavailable'}</h1>
        <p>{list?.description || (!list ? (!client || result?.error ? 'The list could not be loaded. Try again shortly.' : 'This link is invalid or sharing has been turned off.') : '')}</p>
      </section>
      {list && (list.items.length ? <div className="rows">{list.items.map((item, index) => {
        const { film } = item
        const poster = posterUrl(film.poster)
        return <article className="row" key={film.id + '-' + index}>
          <div className="thumb">{poster ? <img src={poster} alt="" /> : <Film />}</div>
          <div className="grow"><h2>{film.title}</h2><p>{[film.year, ...film.genres].filter(Boolean).join(' · ')}</p>
            {item.recommendation && <p className="review">{item.recommendation}</p>}
            <div className="actions">{(['de', 'en'] as const).map(language => {
              const url = trailerUrl(film.trailers[language] ?? '')
              return url ? <a key={language} className="button subtle" href={url} target="_blank" rel="noreferrer">{language === 'de' ? 'German' : 'English'} Trailer ↗</a> : null
            })}</div>
          </div>
        </article>
      })}</div> : <p className="empty">This list is empty.</p>)}
      <Credits />
    </main>
  </>
}
