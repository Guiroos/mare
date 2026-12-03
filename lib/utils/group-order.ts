// Ordem dos grupos de categoria: `sortOrder` (o que as setas de /categorias gravam),
// nome decifrado só como desempate. O nome é cifrado, então o desempate roda em JS —
// `ORDER BY name` no SQL ordenaria ciphertext (.claude/crypto.md).

export type OrderableGroup = { sortOrder: number; name: string }

export function compareGroupOrder(a: OrderableGroup, b: OrderableGroup): number {
  return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR')
}
