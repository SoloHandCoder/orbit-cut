import { useEffect, useState } from 'react'
import { Icon } from './icons'

const PROBLEM = /\b(couldn't|could not|can't|cannot|failed|missing|error|not found|unsupported|too big|no )/i

/** The short message at the top of the window. It slides away instead of vanishing. */
export function Toast({ text }: { text: string | null }): JSX.Element | null {
  const [shown, setShown] = useState<string | null>(text)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (text) {
      setShown(text)
      setLeaving(false)
      return
    }
    if (!shown) return
    setLeaving(true)
    const t = setTimeout(() => {
      setShown(null)
      setLeaving(false)
    }, 160)
    return () => clearTimeout(t)
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null
  const problem = PROBLEM.test(shown)
  return (
    <div className={`toast ${leaving ? 'leaving' : ''} ${problem ? 'problem' : ''}`} role="status" aria-live="polite">
      <Icon name={problem ? 'info' : 'check'} size={14} />
      <span>{shown}</span>
    </div>
  )
}
