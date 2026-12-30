import type { Metadata, Viewport } from 'next'
import './styles.css'

export const metadata: Metadata = {
  title: 'Film Diary',
  description: 'A personal film diary and curated watchlists.',
  applicationName: 'Film Diary',
  appleWebApp: { capable: true, title: 'Film Diary', statusBarStyle: 'black-translucent' },
  icons: {
    icon: '/icons/film-diary-192.png',
    apple: '/icons/film-diary-180.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#101117',
  viewportFit: 'cover',
}

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>
}
