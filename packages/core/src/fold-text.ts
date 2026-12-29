/**
 * `text` as searches compare it: without accents and in lower case, so "pao" finds "Pão". Marks
 * that are not on a letter, such as a hyphen, stay.
 */
export function foldText(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();
}
