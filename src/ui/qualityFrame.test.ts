import { describe, expect, it } from 'vitest'
import avatarSrc from './workerAvatar.vue?raw'
import { QUALITY_FRAME_MATERIALS, qualityFrameMaterial } from './workerQuality'

describe('十档材质头像框', () => {
  it('1~10 档各对应一种材质，脏档落到原木', () => {
    expect(QUALITY_FRAME_MATERIALS).toHaveLength(10)
    for (let t = 1; t <= 10; t++) expect(qualityFrameMaterial(t)).toBe(QUALITY_FRAME_MATERIALS[t - 1])
    expect(qualityFrameMaterial(undefined)).toBe('rope')
    expect(qualityFrameMaterial(99)).toBe('rope')
  })

  it('每种材质都有样式，幻彩旋转带减弱动效兜底', () => {
    for (const m of QUALITY_FRAME_MATERIALS) expect(avatarSrc).toContain(`.mat-${m} {`)
    expect(avatarSrc).toMatch(/prefers-reduced-motion: reduce\) \{ \.mat-prism \.mat-frame \{ animation: none/)
  })
})
