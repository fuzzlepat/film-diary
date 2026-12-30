import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Film Diary',
    short_name: 'Film Diary',
    description: 'A personal film diary and curated watchlists.',
    lang: 'en',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#101117',
    theme_color: '#101117',
    icons: [
      { src: '/icons/film-diary-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/film-diary-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/film-diary-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
