import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { AI_COLOR } from '../../src/shared/ai-colors'

it('matches the CSS token', () => {
  const css = readFileSync(join(import.meta.dirname, '../../src/renderer/src/styles.css'), 'utf8')
  const token = (name: string) => new RegExp(`${name}: (#[0-9a-f]+);`).exec(css)?.[1]
  expect(token('--color-ai')).toBe(AI_COLOR)
})
