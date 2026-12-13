import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { BRAND } from '@/lib/brand'

// Geist, self-hosted (variable weights 100–900), so the build never depends on Google Fonts
const geist = localFont({ src: [{ path: './fonts/geist-latin.woff2', weight: '100 900' }, { path: './fonts/geist-latin-ext.woff2', weight: '100 900' }], variable: '--font-geist', display: 'swap' })
const geistMono = localFont({ src: [{ path: './fonts/geist-mono-latin.woff2', weight: '100 900' }, { path: './fonts/geist-mono-latin-ext.woff2', weight: '100 900' }], variable: '--font-geist-mono', display: 'swap' })

const SITE = `https://${BRAND.domain}`
const DESC = 'Post-quantum key custody, an offline transaction decoder and a live exposure scanner for Robinhood Chain.'
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: `${BRAND.name} — Post-Quantum Key Custody`,
  description: DESC,
  openGraph: { type: 'website', url: SITE, siteName: BRAND.name, title: `${BRAND.name} — Post-Quantum Key Custody`, description: DESC },
  twitter: { card: 'summary_large_image', title: `${BRAND.name} — Post-Quantum Key Custody`, description: DESC },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#000000',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${geist.variable} ${geistMono.variable} antialiased`}>
        {children}
      </body>
    </html>
  )
}
