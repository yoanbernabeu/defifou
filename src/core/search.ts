/** Recherche tolérante pour l'enfant : sans accents, sans casse, mots dans n'importe quel ordre. */

/** Texte comparable : minuscules, sans accents ni ponctuation. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .trim()
}

/** Chaque mot tapé apparaît dans le titre (ordre libre). Une saisie vide ne trouve rien. */
export function matchesSearch(title: string, query: string): boolean {
  const words = normalizeSearch(query).split(' ').filter(Boolean)
  if (words.length === 0) return false
  const haystack = normalizeSearch(title)
  return words.every((w) => haystack.includes(w))
}
