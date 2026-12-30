import { expect, it } from 'vitest'
import { AI_COLOR } from '../../src/shared/ai-colors'
import { readStyles } from './read-styles'

it('matches the CSS token', () => {
  const css = readStyles()
  const token = (name: string) => new RegExp(`${name}: (#[0-9a-f]+);`).exec(css)?.[1]
  expect(token('--color-ai')).toBe(AI_COLOR)
})
