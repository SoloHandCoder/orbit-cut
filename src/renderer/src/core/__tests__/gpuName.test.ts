import { describe, expect, it } from 'vitest'
import { cleanGpuName } from '../gpuName'

describe('cleanGpuName', () => {
  it('keeps just the card name from a Windows (Direct3D) renderer string', () => {
    expect(cleanGpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('NVIDIA GeForce RTX 3060')
    expect(cleanGpuName('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Intel(R) UHD Graphics 620')
    expect(cleanGpuName('ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('AMD Radeon RX 6700 XT')
  })
  it('says the CPU for software rendering', () => {
    expect(cleanGpuName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe('the CPU (no graphics card)')
  })
  it('handles Mac and plain strings', () => {
    expect(cleanGpuName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2')
    expect(cleanGpuName('Mali-G78')).toBe('Mali-G78')
    expect(cleanGpuName('  ')).toBeNull()
  })
})
