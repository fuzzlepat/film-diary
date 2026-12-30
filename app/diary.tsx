'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Clapperboard, Film as FilmIcon, List, Plus, Search, Share2, Star, Trash2, X } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { Credits } from './credits'
import { diaryEntries, posterUrl, trailerUrl, trailerEmbed, type DiaryData, type Film, type FilmList, type Language, type Trailers, type Viewing } from '../lib/films'
import { supabase } from '../lib/supabase'

type Tab = 'Diary' | 'Search' | 'Lists'
type LogEditor = { film: Film; viewing?: Viewing }
const empty: DiaryData = { viewings: [], lists: [], trailers: [] }
const languageLabels = { de: 'German', en: 'English' }
const navigation = [{ label: 'Diary', icon: BookOpen }, { label: 'Search', icon: Search }, { label: 'Lists', icon: List }] as const

function today() {
  const local = new Date()
  return new Date(local.getTime() - local.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function Poster({ film, className = 'thumb' }: { film: Film; className?: string }) {
  const poster = posterUrl(film.poster)
  return <div className={className}>{poster ? <img src={poster} alt="" /> : <FilmIcon aria-hidden />}</div>
}

function dateLabel(date: string) {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))
}

async function shareLink(title: string, url: string) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url })
      return ''
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return ''
    }
  }
  await navigator.clipboard.writeText(url)
  return 'Link copied.'
}

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-heading"><h2>{title}</h2><button className="icon" aria-label="Close dialog" onClick={close}><X /></button></div>
    {children}
  </dialog>
}

export function DiaryApp() {
  const [client] = useState(supabase)
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(Boolean(client))
  const [data, setData] = useState(empty)
  const [loadedUser, setLoadedUser] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('Diary')
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState('recent')
  const [term, setTerm] = useState('')
  const [results, setResults] = useState<Film[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [film, setFilm] = useState<Film | null>(null)
  const [filmLoading, setFilmLoading] = useState(false)
  const [editor, setEditor] = useState<LogEditor | null>(null)
  const [listId, setListId] = useState<string | null>(null)
  const [newList, setNewList] = useState(false)
  const [listPicker, setListPicker] = useState(false)
  const [play, setPlay] = useState<{ label: string; url: string } | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const [signUp, setSignUp] = useState(false)
  const activeList = data.lists.find(list => list.id === listId)
  const userId = session?.user.id
  const trailerOverrides = film ? data.trailers.find(row => row.film_id === film.id)?.links : undefined

  useEffect(() => {
    if (!client) return
    const { data: subscription } = client.auth.onAuthStateChange((_event, current) => {
      setSession(current)
      setAuthLoading(false)
    })
    return () => subscription.subscription.unsubscribe()
  }, [client])

  useEffect(() => {
    if (!client || !userId) return
    let cancelled = false
    async function load() {
      if (!client) return
      setLoadedUser(null)
      setError('')
      try {
        const [viewings, lists, trailers] = await Promise.all([
          client.from('viewings').select('id,film,watched_on,rating,review').eq('owner_id', userId).order('watched_on', { ascending: false }).order('id').range(0, 999),
          client.from('film_lists').select('id,title,description,items,share_token').eq('owner_id', userId).order('title'),
          client.from('film_trailers').select('film_id,links').eq('owner_id', userId),
        ])
        if (cancelled) return
        if (viewings.error || lists.error || trailers.error) throw new Error('Your diary could not be loaded.')
        const allViewings = [...viewings.data] as Viewing[]
        let page = allViewings
        while (page.length && allViewings.length % 1000 === 0) {
          const next = await client.from('viewings').select('id,film,watched_on,rating,review').eq('owner_id', userId)
            .order('watched_on', { ascending: false }).order('id').range(allViewings.length, allViewings.length + 999)
          if (cancelled) return
          if (next.error) throw new Error('Your diary could not be loaded.')
          page = next.data as Viewing[]
          allViewings.push(...page)
        }
        setData({ viewings: allViewings, lists: lists.data as FilmList[], trailers: trailers.data as DiaryData['trailers'] })
      } catch {
        if (!cancelled) { setData(empty); setError('Your diary could not be loaded. Refresh the page to retry.') }
      } finally {
        if (!cancelled) setLoadedUser(userId ?? null)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [client, userId])

  const genres = useMemo(() => [...new Set(data.viewings.flatMap(viewing => viewing.film.genres))].sort(), [data.viewings])
  const entries = useMemo(() => diaryEntries(data.viewings, query, genre, sort), [data.viewings, query, genre, sort])

  function navigate(next: Tab) {
    setTab(next); setFilm(null); setListId(null); setError(''); setMessage('')
  }

  async function run(action: () => Promise<void>) {
    setWorking(true); setError(''); setMessage('')
    try { await action() }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Something went wrong. Please try again.') }
    finally { setWorking(false) }
  }

  async function auth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client) return
    const form = new FormData(event.currentTarget)
    const credentials = { email: String(form.get('email')), password: String(form.get('password')) }
    await run(async () => {
      const result = signUp ? await client.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
        : await client.auth.signInWithPassword(credentials)
      if (result.error) throw result.error
      if (signUp && !result.data.session) setMessage('Check your email to confirm your account, then sign in.')
    })
  }

  async function filmRequest<T>(params: Record<string, string>) {
    const response = await fetch('/api/films?' + new URLSearchParams(params), {
      headers: { Authorization: 'Bearer ' + session?.access_token },
    })
    if (!response.ok) throw new Error((await response.json()).error ?? 'Film information could not be loaded.')
    return response.json() as Promise<T>
  }

  async function search(event: FormEvent) {
    event.preventDefault()
    if (!term.trim() || searching) return
    setSearching(true); setError(''); setResults(null)
    try { setResults(await filmRequest<Film[]>({ q: term.trim() })) }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Search failed.') }
    finally { setSearching(false) }
  }

  async function openFilm(selected: Film, loadDetails = false) {
    setFilm(selected); setError(''); setMessage('')
    if (!loadDetails) return
    setFilmLoading(true)
    try {
      const detailed = await filmRequest<Film>({ id: String(selected.id) })
      setFilm(current => current?.id === selected.id ? detailed : current)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Film information could not be loaded.')
    } finally { setFilmLoading(false) }
  }

  async function saveViewing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || !editor) return
    const form = new FormData(event.currentTarget)
    const record = { film: editor.film, watched_on: String(form.get('date')), rating: Number(form.get('rating')), review: String(form.get('review')).trim() }
    const existing = editor.viewing?.id
    await run(async () => {
      const request = existing ? client.from('viewings').update(record).eq('id', existing) : client.from('viewings').insert(record)
      const result = await request.select('id,film,watched_on,rating,review').single()
      if (result.error) throw result.error
      setData(current => ({ ...current, viewings: [result.data as Viewing, ...current.viewings.filter(item => item.id !== existing)] }))
      setEditor(null); setMessage(existing ? 'Viewing updated.' : 'Viewing logged.')
    })
  }

  async function deleteViewing(id: string) {
    if (!client || !confirm('Delete this viewing from your diary?')) return
    await run(async () => {
      const result = await client.from('viewings').delete().eq('id', id).select('id').single()
      if (result.error) throw result.error
      setData(current => ({ ...current, viewings: current.viewings.filter(viewing => viewing.id !== id) }))
      setMessage('Viewing deleted.')
    })
  }

  async function persistList(changes: Partial<Omit<FilmList, 'id'>>, id?: string) {
    if (!client) return
    const request = id ? client.from('film_lists').update(changes).eq('id', id) : client.from('film_lists').insert(changes)
    const result = await request.select('id,title,description,items,share_token').single()
    if (result.error) throw result.error
    const saved = result.data as FilmList
    setData(current => ({ ...current, lists: [...current.lists.filter(list => list.id !== saved.id), saved].sort((a, b) => a.title.localeCompare(b.title)) }))
    return saved
  }

  async function saveList(event: FormEvent<HTMLFormElement>, id?: string, firstFilm?: Film) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    await run(async () => {
      const title = String(form.get('title')).trim()
      if (!title) throw new Error('Enter a list name.')
      const saved = await persistList({ title, description: String(form.get('description')).trim(), ...(firstFilm ? { items: [{ film: firstFilm, recommendation: '' }] } : {}) }, id)
      if (saved && !id) { navigate('Lists'); setNewList(false); setListId(saved.id) }
      setMessage('List saved.')
    })
  }

  async function saveTrailer(event: FormEvent<HTMLFormElement>, language: Language) {
    event.preventDefault()
    if (!client || !film) return
    const value = String(new FormData(event.currentTarget).get('url')).trim()
    await run(async () => {
      const url = value ? trailerUrl(value) : null
      if (value && !url) throw new Error('Enter a valid HTTPS trailer link.')
      const links: Trailers = { ...trailerOverrides }
      if (url) links[language] = url
      else delete links[language]
      const result = await client.from('film_trailers').upsert({ owner_id: userId, film_id: film.id, links }, { onConflict: 'owner_id,film_id' })
      if (result.error) throw result.error
      setData(current => ({ ...current, trailers: [...current.trailers.filter(row => row.film_id !== film.id), { film_id: film.id, links }] }))
      setMessage('Trailer links updated.')
    })
  }

  function displayViewing(viewing: Viewing, showFilm = true) {
    return <article className="row" key={viewing.id}>
      {showFilm && <button className="poster-button" aria-label={'Open ' + viewing.film.title} onClick={() => openFilm(viewing.film)}><Poster film={viewing.film} /></button>}
      <div className="grow">
        {showFilm && <button className="text-button row-title" onClick={() => openFilm(viewing.film)}>{viewing.film.title}</button>}
        <p>{[showFilm && viewing.film.year, dateLabel(viewing.watched_on), showFilm && viewing.film.genres.slice(0, 2).join(' / ')].filter(Boolean).join(' · ')}</p>
        {viewing.review && <p className="review">{viewing.review}</p>}
      </div>
      <span className="rating"><Star size={15} fill="currentColor" /> {Number(viewing.rating).toFixed(1)}</span>
      <button className="button subtle" disabled={working} onClick={() => setEditor({ film: viewing.film, viewing })}>Edit</button>
      <button className="icon" disabled={working} aria-label="Delete viewing" onClick={() => deleteViewing(viewing.id)}><Trash2 size={17} /></button>
    </article>
  }

  const feedback = <>{error && <p className="notice error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}</>

  return <>
    <header className="top"><div className="top-inner">
      <button className="brand text-button" onClick={() => navigate('Diary')}><Clapperboard /> Film Diary</button>
      {session && <nav aria-label="Main navigation">{navigation.map(({ label, icon: Icon }) =>
        <button key={label} aria-current={tab === label ? 'page' : undefined} onClick={() => navigate(label)}><Icon size={16} />{label}</button>)}</nav>}
      {session && <button disabled={working} className="button subtle signout" onClick={() => run(async () => {
        const result = await client?.auth.signOut()
        if (result?.error) throw result.error
        setData(empty); setLoadedUser(null); setResults(null); setTerm(''); setQuery(''); setGenre(''); navigate('Diary')
      })}>Sign out</button>}
    </div></header>
    <main>
      {!editor && !newList && !listPicker && feedback}
      {authLoading ? <p className="empty" role="status">Loading your session…</p> : !session ?
        <section className="welcome">
          <div className="intro"><p className="eyebrow"><Clapperboard size={16} /> Your personal film journal</p>
            <h1>Every film.<br /><em>Worth remembering.</em></h1>
            <p>Keep track of what you watch, write down what stayed with you, and share your favorite films with friends.</p>
          </div>
          <div className="panel auth-panel"><h2>{signUp ? 'Create your account' : 'Sign in'}</h2>
            {client ? <><form className="stack" onSubmit={auth}>
              <label>Email<input type="email" name="email" required autoComplete="email" /></label>
              <label>Password<input type="password" name="password" required minLength={signUp ? 6 : undefined} autoComplete={signUp ? 'new-password' : 'current-password'} /></label>
              <button disabled={working} className="button primary">{working ? 'Please wait…' : signUp ? 'Create account' : 'Sign in'}</button>
            </form><button className="text-button switch" onClick={() => { setSignUp(!signUp); setError(''); setMessage('') }}>{signUp ? 'Already have an account? Sign in' : 'New to Film Diary? Create an account'}</button></>
            : <p>Connect Supabase to enable accounts. See the project README for setup.</p>}
          </div>
        </section> : loadedUser !== userId ? <p className="empty" role="status">Loading your diary…</p> : film ?
        <section>
          <button className="text-button back" onClick={() => { setFilm(null); setError(''); setMessage('') }}>← Back to {tab.toLowerCase()}</button>
          <div className="film-hero" style={{ backgroundImage: posterUrl(film.backdrop, true) ? 'linear-gradient(90deg, #171821 15%, #171821c8 65%, #1718216b), url(' + posterUrl(film.backdrop, true) + ')' : undefined }}>
            <Poster film={film} className="hero-poster" />
            <div className="grow"><p className="eyebrow">{[film.year, ...film.genres].filter(Boolean).join(' · ')}</p><h1>{film.title}</h1>
              {film.originalTitle && film.originalTitle !== film.title && <p>{film.originalTitle}</p>}
              {film.overview && <p>{film.overview}</p>}
              <div className="actions"><button className="button primary" disabled={filmLoading || working} onClick={() => setEditor({ film })}><Plus size={17} /> Log viewing</button>
                <button className="button subtle" disabled={filmLoading || working} onClick={() => setListPicker(true)}><List size={17} /> Add to list</button></div>
            </div>
          </div>
          {filmLoading ? <p className="empty" role="status">Loading film details…</p> : <div className="details">
            <section className="panel"><h2>Trailers</h2>{(['de', 'en'] as const).map(language => {
              const url = trailerUrl(trailerOverrides?.[language] ?? film.trailers[language] ?? '')
              const label = languageLabels[language] + ' Trailer'
              const embeds = url && trailerEmbed(url)
              return <div className="trailer" key={language}>
                <div className="actions">
                  {url ? <>{embeds ? <button className="button subtle" onClick={() => setPlay({ label, url })}>▶ {label}</button> :
                    <a className="button subtle" href={url} target="_blank" rel="noreferrer">{label} ↗</a>}
                    <button className="icon" aria-label={'Share ' + label} onClick={() => run(async () => setMessage(await shareLink(film.title + ' · ' + label, url)))}><Share2 size={17} /></button></> :
                    <p>{label} is unavailable.</p>}
                </div>
                <details><summary>{trailerOverrides?.[language] ? 'Edit' : 'Add'} {languageLabels[language]} trailer link</summary>
                  <form className="actions" key={film.id + language} onSubmit={event => saveTrailer(event, language)}>
                    <input type="url" name="url" defaultValue={trailerOverrides?.[language] ?? ''} aria-label={label + ' URL'} placeholder="https://…" />
                    <button className="button subtle" disabled={working}>Save link</button>
                  </form>
                </details>
              </div>
            })}</section>
            <section className="panel"><h2>{film.directors.length > 1 ? 'Directors' : 'Director'}</h2><p>{film.directors.join(', ') || 'Director information unavailable.'}</p>
              <h2>Cast</h2>{film.cast.length ? <ul className="cast">{film.cast.map((person, index) => <li key={index}><strong>{person.name}</strong><span>{person.character}</span></li>)}</ul> : <p>Cast information unavailable.</p>}
            </section>
          </div>}
          <h2 className="section-title">Viewing history</h2>
          {data.viewings.some(entry => entry.film.id === film.id) ? <div className="rows">{[...data.viewings].sort((a, b) => b.watched_on.localeCompare(a.watched_on)).filter(entry => entry.film.id === film.id).map(entry => displayViewing(entry, false))}</div> :
            <p className="empty">You haven’t logged a viewing for this film.</p>}
        </section> : tab === 'Diary' ?
        <section><div className="intro split"><div><p className="eyebrow">Personal journal</p><h1>My diary</h1><p>Every viewing, rating, and review in one place.</p></div>
          <button className="button primary" onClick={() => navigate('Search')}><Plus size={18} /> Log a film</button></div>
          <div className="toolbar">
            <label className="searchbox"><Search size={18} /><input placeholder="Search your diary" aria-label="Search your diary" value={query} onChange={event => setQuery(event.target.value)} /></label>
            <select aria-label="Filter by genre" value={genre} onChange={event => setGenre(event.target.value)}><option value="">All genres</option>{genres.map(name => <option key={name}>{name}</option>)}</select>
            <select aria-label="Sort diary" value={sort} onChange={event => setSort(event.target.value)}><option value="recent">Newest viewing</option><option value="rating">Highest rating</option><option value="title">Title A–Z</option></select>
          </div>
          <h2 className="section-title">{entries.length} {entries.length === 1 ? 'viewing' : 'viewings'}</h2>
          {entries.length ? <div className="rows">{entries.map(entry => displayViewing(entry))}</div> :
            <div className="empty"><BookOpen /><h2>{data.viewings.length ? 'No matching viewings' : 'Your diary is empty'}</h2><p>{data.viewings.length ? 'Try another title or genre.' : 'Search for a film to log your first viewing.'}</p></div>}
        </section> : tab === 'Search' ?
        <section><div className="intro"><p className="eyebrow">Film catalog</p><h1>Find a film</h1><p>Look up a film to log a viewing or add it to a list.</p></div>
          <form className="toolbar" onSubmit={search}><label className="searchbox"><Search size={18} /><input placeholder="Search by film title" aria-label="Film title" value={term} onChange={event => setTerm(event.target.value)} required maxLength={150} /></label>
            <button className="button primary" disabled={searching}>{searching ? 'Searching…' : 'Search'}</button></form>
          {searching && <p className="empty" role="status">Searching TMDB…</p>}
          {results && (results.length ? <div className="film-grid">{results.map(result => <button className="film-card" key={result.id} onClick={() => openFilm(result, true)}>
            <Poster film={result} className="card-poster" /><span><strong>{result.title}</strong><small>{result.year || 'Year unavailable'}</small></span></button>)}</div> :
            <p className="empty">No films matched that title.</p>)}
        </section> : activeList ?
        <section><button className="text-button back" onClick={() => setListId(null)}>← All lists</button><div className="intro split"><div><p className="eyebrow">{activeList.share_token ? 'Link sharing enabled' : 'Private list'}</p><h1>{activeList.title}</h1><p>{activeList.description}</p></div>
          <button className="button primary" onClick={() => navigate('Search')}><Plus size={18} /> Find films</button></div>
          <div className="panel"><div className="actions">
            {activeList.share_token ? <>
              <button className="button primary" disabled={working} onClick={() => run(async () => setMessage(await shareLink(activeList.title, location.origin + '/shared/' + activeList.share_token)))}><Share2 size={17} /> Share list</button>
              <button className="button subtle" disabled={working} onClick={() => run(async () => {
                await navigator.clipboard.writeText(location.origin + '/shared/' + activeList.share_token)
                setMessage('Link copied.')
              })}>Copy link</button>
              <button className="button subtle" disabled={working} onClick={() => run(async () => {
                await persistList({ share_token: null }, activeList.id); setMessage('Sharing turned off.')
              })}>Revoke link</button>
            </> : <button className="button subtle" disabled={working} onClick={() => run(async () => {
              await persistList({ share_token: crypto.randomUUID() }, activeList.id); setMessage('Anyone with the link can now view this list.')
            })}><Share2 size={17} /> Enable sharing</button>}
          </div><details><summary>Edit list details</summary><form className="stack" key={activeList.id} onSubmit={event => saveList(event, activeList.id)}>
            <label>List name<input name="title" defaultValue={activeList.title} maxLength={100} required /></label>
            <label>Description<textarea name="description" defaultValue={activeList.description} maxLength={1000} /></label>
            <button className="button subtle" disabled={working}>Save details</button></form></details></div>
          <h2 className="section-title">{activeList.items.length} {activeList.items.length === 1 ? 'film' : 'films'}</h2>
          {activeList.items.length ? <div className="rows">{activeList.items.map((item, index) => {
            const updateItems = (items: FilmList['items']) => run(async () => { await persistList({ items }, activeList.id) })
            const move = (offset: number) => {
              const items = [...activeList.items]
              const [moved] = items.splice(index, 1)
              items.splice(index + offset, 0, moved)
              void updateItems(items)
            }
            return <article className="row" key={item.film.id}>
              <button className="poster-button" aria-label={'Open ' + item.film.title} onClick={() => openFilm(item.film)}><Poster film={item.film} /></button>
              <div className="grow"><button className="text-button row-title" onClick={() => openFilm(item.film)}>{item.film.title}</button><p>{item.film.year}</p>
                <form className="actions recommendation" onSubmit={event => {
                  event.preventDefault()
                  const recommendation = String(new FormData(event.currentTarget).get('recommendation')).trim()
                  void updateItems(activeList.items.map((entry, position) => position === index ? { ...entry, recommendation } : entry))
                }}>
                  <input aria-label={'Recommendation for ' + item.film.title} placeholder="Add a recommendation" maxLength={500} name="recommendation" defaultValue={item.recommendation} />
                  <button disabled={working} className="button subtle">Save</button>
                </form></div>
              <div className="actions"><button className="icon" aria-label="Move film up" disabled={working || index === 0} onClick={() => move(-1)}><ArrowUp size={17} /></button>
                <button className="icon" aria-label="Move film down" disabled={working || index === activeList.items.length - 1} onClick={() => move(1)}><ArrowDown size={17} /></button>
                <button className="icon" aria-label="Remove film from list" disabled={working} onClick={() => updateItems(activeList.items.filter((_, position) => position !== index))}><Trash2 size={17} /></button></div>
            </article>
          })}</div> : <p className="empty">Find a film and use Add to list to start building this collection.</p>}
        </section> :
        <section><div className="intro split"><div><p className="eyebrow">Curated collections</p><h1>My lists</h1><p>Group films and send a collection to friends.</p></div>
          <button className="button primary" onClick={() => setNewList(true)}><Plus size={18} /> New list</button></div>
          {data.lists.length ? <div className="list-grid">{data.lists.map(list => <button className="panel list-card" key={list.id} onClick={() => setListId(list.id)}>
            <div className="list-art">{list.items.length ? list.items.slice(0, 3).map(item => <Poster key={item.film.id} film={item.film} />) : <List />}</div>
            <h2>{list.title}</h2><p>{list.items.length} {list.items.length === 1 ? 'film' : 'films'} · {list.share_token ? 'Shared by link' : 'Private'}</p></button>)}</div> :
            <div className="empty"><List /><h2>No lists yet</h2><p>Create a list to start collecting films.</p></div>}
        </section>}
      <Credits />
    </main>
    {editor && <Modal title={editor.viewing ? 'Edit viewing' : 'Log a viewing'} close={() => { if (!working) setEditor(null) }}>
      {feedback}<p>{editor.film.title}</p><form className="stack" onSubmit={saveViewing}>
        <label>Date watched<input type="date" name="date" required defaultValue={editor.viewing?.watched_on ?? today()} /></label>
        <label>Rating<select name="rating" defaultValue={editor.viewing?.rating ?? ''} required><option disabled value="">Choose a rating</option>
          {Array.from({ length: 9 }, (_, index) => (index + 2) / 2).map(rating => <option key={rating} value={rating}>{rating} / 5</option>)}</select></label>
        <label>Review <small>Optional</small><textarea name="review" maxLength={2000} defaultValue={editor.viewing?.review} placeholder="What stayed with you?" /></label>
        <button disabled={working} className="button primary">{working ? 'Saving…' : 'Save viewing'}</button>
      </form></Modal>}
    {newList && <Modal title={film ? 'Create a list and add film' : 'Create a list'} close={() => { if (!working) setNewList(false) }}>
      {feedback}<form className="stack" onSubmit={event => saveList(event, undefined, film ?? undefined)}>
        <label>List name<input name="title" required maxLength={100} /></label><label>Description<textarea name="description" maxLength={1000} /></label>
        <button className="button primary" disabled={working}>Create list</button>
      </form></Modal>}
    {listPicker && film && <Modal title="Add to a list" close={() => { if (!working) setListPicker(false) }}>
      {feedback}<div className="stack">{data.lists.length ? data.lists.map(list => {
        const included = list.items.some(item => item.film.id === film.id)
        return <button className="button subtle" key={list.id} disabled={working || included} onClick={() => run(async () => {
          await persistList({ items: [...list.items, { film, recommendation: '' }] }, list.id)
          setListPicker(false); setMessage('Added to ' + list.title + '.')
        })}>{list.title}{included ? ' · Already added' : ''}</button>
      }) : <><p>Create a list before adding a film.</p><button className="button primary" onClick={() => { setListPicker(false); setNewList(true) }}>Create a list</button></>}</div>
    </Modal>}
    {play && <Modal title={play.label} close={() => setPlay(null)}>
      <iframe className="video" title={play.label} src={trailerEmbed(play.url) ?? undefined} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      <a className="button subtle" href={play.url} target="_blank" rel="noreferrer">Open on trailer platform ↗</a>
    </Modal>}
  </>
}
