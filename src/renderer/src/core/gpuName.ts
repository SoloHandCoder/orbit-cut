/**
 * A readable name for the graphics card from WebGL's renderer string, for example
 * "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 3060".
 * Software rendering (SwiftShader, used when the graphics card is switched off) reads as "the CPU (no graphics card)".
 */
export function cleanGpuName(raw: string): string | null {
  const s = raw.replace(/\s+/g, ' ').trim()
  if (!s) return null
  if (/swiftshader|llvmpipe|software/i.test(s)) return 'the CPU (no graphics card)'
  let name = s
  const angle = /^ANGLE \((.*)\)$/.exec(s)
  if (angle) {
    // Split the inside on top-level commas: vendor, device, backend.
    const parts: string[] = []
    let depth = 0, cur = ''
    for (const ch of angle[1]) {
      if (ch === '(') depth++
      if (ch === ')') depth--
      if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = '' } else cur += ch
    }
    parts.push(cur.trim())
    name = parts[1] ?? parts[0]
  }
  name = name
    .replace(/^ANGLE \w+ Renderer:\s*/i, '')
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+(Direct3D\S*|vs_\S+|ps_\S+|OpenGL.*|Vulkan.*)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  return name || s
}
