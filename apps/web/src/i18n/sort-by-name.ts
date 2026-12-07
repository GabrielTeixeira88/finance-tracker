/**
 * Sorts by name the way people expect in `language`. Unlike the database's case-insensitive
 * order, accented letters sort next to their plain letter ("Cartão" before "Carteira"), and
 * numbers sort by value ("Conta 2" before "Conta 10").
 */
export function sortByName<T extends { name: string }>(items: readonly T[], language: string): T[] {
  const collator = new Intl.Collator(language, { sensitivity: 'base', numeric: true });
  return items.toSorted((a, b) => collator.compare(a.name, b.name));
}
