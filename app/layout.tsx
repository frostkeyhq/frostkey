import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { BRAND } from '@/lib/brand'
import { publicView } from '@/lib/studio'
import { TokenProvider } from '@/components/token-bar'

// Geist, self-hosted (variable weights 100–900), so the build never depends on Google Fonts
const geist = localFont({ src: [{ path: './fonts/geist-latin.woff2', weight: '100 900' }, { path: './fonts/geist-latin-ext.woff2', weight: '100 900' }], variable: '--font-geist', display: 'swap' })
const geistMono = localFont({ src: [{ path: './fonts/geist-mono-latin.woff2', weight: '100 900' }, { path: './fonts/geist-mono-latin-ext.woff2', weight: '100 900' }], variable: '--font-geist-mono', display: 'swap' })

const SITE = `https://${BRAND.domain}`
const DESC = 'Post-quantum keys, an offline transaction decoder and a live exposure scanner for Robinhood Chain.'
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: `${BRAND.name} — Post-Quantum Keys`,
  description: DESC,
  openGraph: { type: 'website', url: SITE, siteName: BRAND.name, title: `${BRAND.name} — Post-Quantum Keys`, description: DESC },
  twitter: { card: 'summary_large_image', title: `${BRAND.name} — Post-Quantum Keys`, description: DESC },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#000000',
}

export const dynamic = 'force-dynamic'

// token state for the first render; a slow RPC never holds the page (falls back to the client fetch)
const seed = () => Promise.race([publicView().catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 1500))])

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${geist.variable} ${geistMono.variable} antialiased`}>
        <TokenProvider initial={await seed()}>{children}</TokenProvider>
      </body>
    </html>
  )
}
