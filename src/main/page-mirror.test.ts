import { describe, expect, it } from 'vitest'
import { createPageMirror, type FrameId } from './page-mirror'

const shell = { frameTreeNodeId: 1 }
const page = { frameTreeNodeId: 7 }
const mirror = (shellFrame: FrameId | null = shell, pageFrame: FrameId | null = page) =>
  createPageMirror({ shellFrame: () => shellFrame, pageFrame: () => pageFrame })

describe('createPageMirror', () => {
  it('gives the app shell the page being viewed, picture only', () => {
    expect(mirror()({ frame: { frameTreeNodeId: 1 }, videoRequested: true })).toEqual({
      video: page,
    })
  })

  it('refuses any other frame', () => {
    expect(mirror()({ frame: { frameTreeNodeId: 2 }, videoRequested: true })).toBeNull()
    expect(mirror()({ frame: null, videoRequested: true })).toBeNull()
    expect(mirror(null)({ frame: shell, videoRequested: true })).toBeNull()
  })

  it('refuses when there is no page or no video is asked for', () => {
    expect(mirror(shell, null)({ frame: shell, videoRequested: true })).toBeNull()
    expect(mirror()({ frame: shell, videoRequested: false })).toBeNull()
  })
})
