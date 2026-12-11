import { setSimInput } from '../sim'
import { simInputOf } from '../evaluate'
import { describe, expect, it } from 'vitest'
import { fromTemplate, TEMPLATES } from '../templates'
import { parseProject } from '../factory'
import { evaluateObject } from '../evaluate'

describe('templates', () => {
  for (const { id } of TEMPLATES) {
    it(`${id} builds a valid project that survives a save/load`, () => {
      const p = fromTemplate(id)
      expect(p.objects.some((o) => o.id === p.cameraId)).toBe(true)
      const back = parseProject(JSON.stringify(p))
      expect(back.objects).toHaveLength(p.objects.length)
      for (const o of back.objects) for (const t of [0, p.duration / 2, p.duration]) {
        for (const v of Object.values(evaluateObject(o, t))) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true)
      }
    })
  }
  it('title intro types the title on', () => {
    const p = fromTemplate('title')
    const title = p.objects.find((o) => o.text?.content === 'Your title')!
    expect(evaluateObject(title, 0.3).reveal).toBeCloseTo(0)
    expect(evaluateObject(title, 2).reveal).toBeCloseTo(1)
  })
  it('product spin keeps spinning after the intro', () => {
    const p = fromTemplate('spin')
    setSimInput(simInputOf(p))
    const box = p.objects.find((o) => o.kind === 'box')!
    expect(evaluateObject(box, 3).ry).not.toBeCloseTo(evaluateObject(box, 4).ry)
  })
})
