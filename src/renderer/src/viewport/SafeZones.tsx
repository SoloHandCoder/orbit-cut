import { useFeatures, type SafeZone } from '../features'
import { useStore } from '../store'
import { aspectRatio } from '../core/types'
import '../features.css'

interface Zone { x: number; y: number; w: number; h: number; label: string }
interface Platform { name: string; aspect: string; covered: Zone[]; safe: { x: number; y: number; w: number; h: number } }

/**
 * Roughly where each app draws its buttons, captions and bars over a full-screen video, as parts of
 * the frame (0..1 from the top left). Measured from screenshots on a typical phone; apps change,
 * so this is a guide, not a promise.
 */
export const SAFE_ZONES: Record<Exclude<SafeZone, 'off'>, Platform> = {
  tiktok: {
    name: 'TikTok', aspect: '9:16',
    covered: [
      { x: 0, y: 0, w: 1, h: 0.085, label: 'Tabs and search' },
      { x: 0.86, y: 0.36, w: 0.14, h: 0.48, label: 'Like, comment, share' },
      { x: 0, y: 0.78, w: 0.84, h: 0.16, label: 'Name, caption and sound' },
      { x: 0, y: 0.94, w: 1, h: 0.06, label: 'Navigation' }
    ],
    safe: { x: 0.06, y: 0.1, w: 0.78, h: 0.66 }
  },
  shorts: {
    name: 'YouTube Shorts', aspect: '9:16',
    covered: [
      { x: 0, y: 0, w: 1, h: 0.07, label: 'Search and menu' },
      { x: 0.85, y: 0.42, w: 0.15, h: 0.44, label: 'Like, dislike, comments' },
      { x: 0, y: 0.8, w: 0.85, h: 0.12, label: 'Title and channel' },
      { x: 0, y: 0.92, w: 1, h: 0.08, label: 'Navigation' }
    ],
    safe: { x: 0.06, y: 0.09, w: 0.78, h: 0.69 }
  },
  reels: {
    name: 'Instagram Reels', aspect: '9:16',
    covered: [
      { x: 0, y: 0, w: 1, h: 0.08, label: 'Reels and camera' },
      { x: 0.86, y: 0.48, w: 0.14, h: 0.4, label: 'Like, comment, send' },
      { x: 0, y: 0.8, w: 0.86, h: 0.12, label: 'Name and caption' },
      { x: 0, y: 0.92, w: 1, h: 0.08, label: 'Navigation' }
    ],
    safe: { x: 0.06, y: 0.1, w: 0.78, h: 0.68 }
  },
  youtube: {
    name: 'YouTube', aspect: '16:9',
    covered: [
      { x: 0, y: 0, w: 1, h: 0.1, label: 'Title (when paused)' },
      { x: 0, y: 0.87, w: 1, h: 0.13, label: 'Player controls' },
      { x: 0.73, y: 0.6, w: 0.25, h: 0.25, label: 'End screen cards' }
    ],
    safe: { x: 0.05, y: 0.1, w: 0.9, h: 0.76 }
  }
}

export const SAFE_ZONE_ORDER: Exclude<SafeZone, 'off'>[] = ['tiktok', 'shorts', 'reels', 'youtube']

const pct = (n: number): string => `${(n * 100).toFixed(2)}%`

/** Shows where a platform's buttons and captions will cover the video, over Camera view. */
export function SafeZoneOverlay(): JSX.Element | null {
  const zone = useFeatures((s) => s.safeZone)
  const aspect = useStore((s) => s.project.aspect)
  if (zone === 'off') return null
  const p = SAFE_ZONES[zone]
  const mismatch = Math.abs(aspectRatio(aspect) - aspectRatio(p.aspect)) > 0.05
  return (
    <div className="safe-zones" aria-label={`${p.name} safe zones`} data-zone={zone}>
      {p.covered.map((z) => (
        <div key={z.label} className="sz-covered" style={{ left: pct(z.x), top: pct(z.y), width: pct(z.w), height: pct(z.h) }}>
          <span>{z.label}</span>
        </div>
      ))}
      <div className="sz-safe" style={{ left: pct(p.safe.x), top: pct(p.safe.y), width: pct(p.safe.w), height: pct(p.safe.h) }} />
      <div className="sz-badge">
        {p.name} safe zones{mismatch ? ` (made for ${p.aspect}, this video is ${aspect})` : ''}
        <button aria-label="Hide safe zones" title="Hide safe zones" onClick={() => useFeatures.setState({ safeZone: 'off' })}>×</button>
      </div>
    </div>
  )
}
