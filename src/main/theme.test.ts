import { describe, expect, it } from 'vitest'
import type { ThemeState } from '../shared/theme'
import { ThemeController } from './theme'

function setup(saved: string | null, windowsDark = false) {
  let source: 'light' | 'dark' | 'system' = 'system'
  let dark = windowsDark
  const written: string[] = []
  const published: ThemeState[] = []
  const sources: string[] = []
  const theme = new ThemeController({
    read: () => saved,
    write: (choice) => void written.push(choice),
    // Như nativeTheme: đang ép nguồn thì trả theo nguồn, không theo Windows.
    systemDark: () => (source === 'system' ? dark : source === 'dark'),
    setSource: (next) => {
      source = next
      sources.push(next)
    },
    publish: (state) => void published.push(state),
  })
  return { theme, written, published, sources, setWindows: (v: boolean) => (dark = v) }
}

describe('ThemeController', () => {
  it('uses modern when nothing valid is saved', () => {
    for (const saved of [null, 'purple']) {
      const { theme, published, sources, written } = setup(saved)
      theme.start()
      expect(theme.state()).toEqual({ choice: 'modern', theme: 'modern' })
      expect(published).toEqual([{ choice: 'modern', theme: 'modern' }])
      expect(sources).toEqual(['system'])
      expect(written).toEqual([])
    }
  })

  it('applies the saved choice on start', () => {
    const { theme, sources } = setup('dark')
    theme.start()
    expect(theme.state()).toEqual({ choice: 'dark', theme: 'dark' })
    expect(sources).toEqual(['dark'])
  })

  it('saves, applies and publishes a new choice', () => {
    const { theme, written, published } = setup(null)
    theme.start()
    expect(theme.set('light')).toEqual({ choice: 'light', theme: 'light' })
    expect(written).toEqual(['light'])
    expect(published.at(-1)).toEqual({ choice: 'light', theme: 'light' })
  })

  it('reads Windows after releasing the forced source', () => {
    const { theme } = setup('dark', false)
    theme.start()
    expect(theme.set('system')).toEqual({ choice: 'system', theme: 'light' })
  })

  it('follows Windows live only with the system choice', () => {
    const { theme, published, sources, setWindows } = setup('system')
    theme.start()
    expect(theme.state().theme).toBe('light')
    theme.systemChanged()
    expect(published).toHaveLength(1)
    setWindows(true)
    theme.systemChanged()
    expect(published.at(-1)).toEqual({ choice: 'system', theme: 'dark' })
    expect(sources).toEqual(['system'])

    const modern = setup('modern')
    modern.theme.start()
    modern.setWindows(true)
    modern.theme.systemChanged()
    expect(modern.published).toHaveLength(1)
  })
})
