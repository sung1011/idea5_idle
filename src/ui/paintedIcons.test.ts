import { describe, expect, it } from 'vitest'
import { raceTalentOf } from '../sim/raceTalent'
import { TECH_TREE } from '../sim/tech'
import { WORKER_RACE_IDS } from '../sim/types'
import { AUTO_BADGE } from '../sim/workshopDispatch'
import { GLYPH_TO_PAINTED_ICON, PAINTED_ICON_NAMES, paintedIconForGlyph, splitRewardTokens } from './paintedIcons'
import paintedIconSrc from './paintedIcon.vue?raw'

describe('全站厚涂矢量图标映射', () => {
  it('覆盖全部科技节点、种族天赋与自动线徽标 emoji', () => {
    expect(TECH_TREE.length).toBeGreaterThan(30)
    for (const node of TECH_TREE) {
      expect(GLYPH_TO_PAINTED_ICON[node.icon], `tech ${node.id} ${node.icon}`).toBeTruthy()
    }
    for (const race of WORKER_RACE_IDS) {
      const def = raceTalentOf(race)
      if (!def) continue
      expect(GLYPH_TO_PAINTED_ICON[def.icon], `race ${race} ${def.icon}`).toBeTruthy()
    }
    expect(paintedIconForGlyph(AUTO_BADGE)).toBe('infinity')
    expect(paintedIconForGlyph('💎')).toBe('gem')
    expect(paintedIconForGlyph('🪙')).toBe('coin')
  })

  it('每个声明的图标名在 paintedIcon.vue 均有模板分支或默认兜底', () => {
    for (const name of PAINTED_ICON_NAMES) {
      if (name === 'sparkle') continue
      expect(paintedIconSrc, `missing branch for ${name}`).toContain(`'${name}'`)
    }
  })

  it('奖励标签拆分正确识别钻石与纯文本段', () => {
    expect(splitRewardTokens('💎10 · 砂金20')).toEqual([
      { kind: 'icon', name: 'gem' },
      { kind: 'text', text: '10 · 砂金20' },
    ])
  })
})
