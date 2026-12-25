import React from 'react'
import './base.css'
import '../src/styles.css'
import '../src/arena.css'
export const metadata = {
  title: 'Copa Musical',
  description: 'Crie uma sala, compare videoclipes e vote com seus amigos até a grande final.',
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta name="theme-color" content="#0B0E14" />
        <link rel="icon" href="/mark.svg" />
      </head>
      <body>{children}</body>
    </html>
  )
}
