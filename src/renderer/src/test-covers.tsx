import { useLayoutEffect, type ReactNode } from 'react'
import { PageCoversProvider, usePageCovers, type PageCovers } from './hooks/usePageCovers'

let current: PageCovers = { hidden: false, dialogOpen: false }

function Probe(): null {
  const covers = usePageCovers()
  useLayoutEffect(() => {
    current = covers
  })
  return null
}

/** Bọc thành phần cần thử; `pageCovers()` cho biết nó có đang che trang web không. */
export function CoversProbe({ children }: { children: ReactNode }) {
  return (
    <PageCoversProvider>
      {children}
      <Probe />
    </PageCoversProvider>
  )
}

export const pageCovers = (): PageCovers => current
