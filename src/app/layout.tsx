import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'ALEX — AI Content Management System',
  description: 'Platform pengelolaan konten TikTok dengan AI',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
