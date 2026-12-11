/** Files that load in the background (3D models, videos). Export waits for all of them first. */
const pending = new Set<Promise<unknown>>()

export function trackLoad<T>(p: Promise<T>): Promise<T> {
  pending.add(p)
  const done = (): void => void pending.delete(p)
  p.then(done, done)
  return p
}

/** Resolves once nothing is loading (failed loads count as done). */
export async function allLoaded(): Promise<void> {
  while (pending.size) await Promise.allSettled([...pending])
}
