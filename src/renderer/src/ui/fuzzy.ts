/** How well `q` matches `text`: letters in order, with a bonus at word starts and for runs. -1 when it doesn't. */
export function fuzzyScore(q: string, text: string): number {
  if (!q) return 0
  const t = text.toLowerCase()
  const direct = t.indexOf(q)
  if (direct >= 0) return 1000 - direct * 2 - t.length * 0.1 + (direct === 0 || /[\s›]/.test(t[direct - 1]) ? 200 : 0)
  let score = 0, ti = 0, run = 0
  for (const ch of q) {
    if (ch === ' ') continue
    const found = t.indexOf(ch, ti)
    if (found < 0) return -1
    const start = found === 0 || /[\s›(]/.test(t[found - 1])
    run = found === ti ? run + 1 : 0
    score += 10 + (start ? 15 : 0) + run * 5 - Math.min(found - ti, 10)
    ti = found + 1
  }
  return score - t.length * 0.1
}
