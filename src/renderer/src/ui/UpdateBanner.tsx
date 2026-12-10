import { useEffect, useState } from 'react'

export function UpdateBanner(): JSX.Element | null {
  const [s, setS] = useState<{ status: string; info?: Record<string, unknown> } | null>(null)
  useEffect(() => window.api.onUpdate(setS), [])
  if (!s) return null
  if (s.status === 'downloading') return <div className="update-banner">Downloading update… {String(s.info?.percent ?? 0)}%</div>
  if (s.status === 'ready')
    return (
      <div className="update-banner ready">
        Version {String(s.info?.version)} is ready.
        <button className="accent" onClick={() => window.api.installUpdate()}>Restart & update</button>
        <button onClick={() => setS(null)}>Later</button>
      </div>
    )
  return null
}
