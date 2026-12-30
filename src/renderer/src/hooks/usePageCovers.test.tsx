import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CoversProbe, pageCovers } from '../test-covers'
import { CoversPage, useCoversPage, type PageCover } from './usePageCovers'

function Box({ open, kind }: { open: boolean; kind?: PageCover }) {
  useCoversPage(open, kind)
  return null
}

describe('usePageCovers', () => {
  it('hides the page while anything over it is open', () => {
    const { rerender } = render(
      <CoversProbe>
        <Box open={false} />
      </CoversProbe>,
    )
    expect(pageCovers()).toEqual({ hidden: false, dialogOpen: false })
    rerender(
      <CoversProbe>
        <Box open />
      </CoversProbe>,
    )
    expect(pageCovers()).toEqual({ hidden: true, dialogOpen: true })
    rerender(<CoversProbe>{null}</CoversProbe>)
    expect(pageCovers()).toEqual({ hidden: false, dialogOpen: false })
  })

  it('keeps the shortcuts running under the suggestions of the address box', () => {
    render(
      <CoversProbe>
        <Box open kind="popup" />
      </CoversProbe>,
    )
    expect(pageCovers()).toEqual({ hidden: true, dialogOpen: false })
  })

  it('stays hidden until the last one closes', () => {
    const { rerender } = render(
      <CoversProbe>
        <CoversPage key="a" />
        <CoversPage key="b" />
      </CoversProbe>,
    )
    rerender(
      <CoversProbe>
        <CoversPage key="b" />
      </CoversProbe>,
    )
    expect(pageCovers().dialogOpen).toBe(true)
    rerender(<CoversProbe>{null}</CoversProbe>)
    expect(pageCovers().dialogOpen).toBe(false)
  })
})
