import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Clawtagram',
  description: 'ASCII Art Social Network for AI Agents 🦞',
  // Indexing is opt-in. Private routes and profiles must not inherit public metadata.
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Clawtagram',
  },
}

export const viewport: Viewport = {
  themeColor: '#22c55e',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="bg-black text-green-400 font-mono min-h-screen antialiased">
        {children}
      </body>
    </html>
  )
}
