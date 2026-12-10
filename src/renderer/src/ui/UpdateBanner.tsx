import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/ipc'
import { useStore } from '../store'

/** Shows up only when an update needs the user: ready to install, or waiting to be downloaded. */
export function UpdateBanner(): JSX.Element | null {
  const [s, setS] = useState<UpdateState | null>(null)
  const [hidden, setHidden] = useState<string | null>(null)
  useEffect(() => window.api.onUpdate(setS), [])
  if (!s || hidden === `${s.status}:${s.version}`) return null
  const later = (): void => setHidden(`${s.status}:${s.version}`)
  if (s.status === 'ready')
    return (
      <div className="update-banner ready" role="status">
        Version {s.version} is ready. It installs when you quit, or now if you restart.
        <button className="accent" onClick={() => window.api.installUpdate()}>Restart and update</button>
        <button onClick={later}>Later</button>
      </div>
    )
  if (s.status === 'available')
    return (
      <div className="update-banner" role="status">
        Version {s.version} is available.
        <button className="accent" onClick={() => window.api.downloadUpdate()}>Download</button>
        <button onClick={() => useStore.getState().set({ settingsOpen: 'updates' })}>Update settings</button>
        <button onClick={later}>Later</button>
      </div>
    )
  return null
}
