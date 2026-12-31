/** What the big game is played for. The name and the trophy are our own. */
export const CUP = 'CHAMPIONS CUP';

/** The season a day belongs to, such as 2026-27. A new one begins in September. */
export function seasonOf(day: Date): string {
  const first = day.getFullYear() - (day.getMonth() >= 8 ? 0 : 1);
  return `${first}-${String((first + 1) % 100).padStart(2, '0')}`;
}
