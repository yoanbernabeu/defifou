import { describe, expect, it } from 'vitest'
import { matchesSearch, normalizeSearch } from './search'

describe('recherche de défis', () => {
  it('ignore accents, casse et ponctuation', () => {
    expect(normalizeSearch('  Je range ma CHAMBRE, vite ! ')).toBe('je range ma chambre vite')
    expect(normalizeSearch('Prépare-toi')).toBe('prepare toi')
  })

  it('tous les mots tapés, dans n’importe quel ordre', () => {
    expect(matchesSearch('Je range ma chambre', 'chambre rang')).toBe(true)
    expect(matchesSearch('Je me brosse les dents', 'dent')).toBe(true)
    expect(matchesSearch('Je me brosse les dents', 'dents linge')).toBe(false)
  })

  it('une saisie vide ne trouve rien', () => {
    expect(matchesSearch('Je range ma chambre', '  !! ')).toBe(false)
  })
})
