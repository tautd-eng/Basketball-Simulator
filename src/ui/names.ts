/** Names where the family name comes first. */
const FAMILY_FIRST = new Set(['Yao Ming', 'Wang Zhizhi', 'Yi Jianlian', 'Sun Yue', 'Zhou Qi', 'Ha Seung-Jin', 'Yang Hansen']);
/** The family name, for tight places: "World Peace", "Traylor Jr.", "Yao". */
export function lastOf(name: string): string {
  const p = (name ?? '').split(' ');
  if (p.length < 2) return name ?? '';
  return FAMILY_FIRST.has(name) ? p[0] : p.slice(1).join(' ');
}
