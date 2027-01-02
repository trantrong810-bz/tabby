import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMockApi } from '../test-api'
import { useScreens } from './useScreens'
import { useUtilities } from './useUtilities'

const setup = () =>
  renderHook(() => {
    const screens = useScreens()
    return { screens, utilities: useUtilities(screens) }
  }).result

describe('useUtilities', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('opens the menu first, and the utility only after it is picked', () => {
    const result = setup()
    act(() => result.current.utilities.toggleMenu())
    expect(result.current.utilities.menuOpen).toBe(true)
    expect(result.current.screens.screen).toBeNull()
    act(() => result.current.utilities.open('video'))
    expect(result.current.utilities).toMatchObject({
      menuOpen: false,
      tabs: ['video'],
      active: 'video',
    })
    expect(result.current.screens.screen).toEqual({ kind: 'utilities' })
  })

  it('does not open the same utility twice', () => {
    const result = setup()
    act(() => result.current.utilities.open('video'))
    act(() => result.current.utilities.open('video'))
    expect(result.current.utilities.tabs).toEqual(['video'])
  })

  it('closing the last tab goes back to the page', () => {
    const result = setup()
    act(() => result.current.utilities.open('video'))
    act(() => result.current.utilities.close('video'))
    expect(result.current.utilities).toMatchObject({ tabs: [], active: null })
    expect(result.current.screens.screen).toBeNull()
  })

  it('keeps its tabs while another screen is shown', () => {
    const result = setup()
    act(() => result.current.utilities.open('video'))
    act(() => result.current.screens.open({ kind: 'accounts' }))
    expect(result.current.utilities.tabs).toEqual(['video'])
  })
})
