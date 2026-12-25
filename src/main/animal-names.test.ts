import { describe, expect, it } from 'vitest'
import { ANIMAL_NAMES, nextAnimalName } from './animal-names'

describe('ANIMAL_NAMES', () => {
  for (const lang of ['vi', 'en'] as const) {
    it(`has many clean, distinct ${lang} names`, () => {
      const names = ANIMAL_NAMES[lang]
      expect(names.length).toBeGreaterThanOrEqual(120)
      expect(new Set(names.map((n) => n.toLocaleLowerCase('vi'))).size).toBe(names.length)
      for (const n of names) {
        expect(n).toBe(n.trim())
        expect(n.length).toBeLessThanOrEqual(30)
        expect(n.charAt(0)).toBe(n.charAt(0).toLocaleUpperCase('vi'))
        expect(n.slice(1)).toBe(n.slice(1).toLocaleLowerCase('vi'))
        expect(n).toBe(n.normalize('NFC'))
        expect(n).not.toMatch(
          /^(chó|lợn|khỉ|đỉa|giòi|rệp|dog|pig|monkey|ape|leech|rat|cockroach)$/i,
        )
      }
      const sorted = [...names].sort((a, b) => a.localeCompare(b, lang))
      expect(names).not.toEqual(sorted)
    })
  }

  it('starts with the fox', () => {
    expect(ANIMAL_NAMES.vi[0]).toBe('Cáo')
    expect(ANIMAL_NAMES.en[0]).toBe('Fox')
  })
})

describe('nextAnimalName', () => {
  const names = ['Cáo', 'Gấu trúc', 'Ong']

  it('takes the first name that was never used', () => {
    expect(nextAnimalName([], names)).toBe('Cáo')
    expect(nextAnimalName(['Cáo'], names)).toBe('Gấu trúc')
    expect(nextAnimalName(['Gấu trúc'], names)).toBe('Cáo')
    expect(nextAnimalName(['cáo ', 'GẤU TRÚC', ''], names)).toBe('Ong')
  })

  it('adds numbers once every name was used', () => {
    expect(nextAnimalName(names, names)).toBe('Cáo 2')
    expect(nextAnimalName([...names, 'Cáo 2'], names)).toBe('Gấu trúc 2')
    expect(nextAnimalName([...names, 'Cáo 2', 'Gấu trúc 2', 'Ong 2'], names)).toBe('Cáo 3')
  })

  it('returns an empty string without a list', () => {
    expect(nextAnimalName(['x'], [])).toBe('')
  })
})
