import { describe, expect, it } from 'vitest'
import { addToBank } from './bank'
import { createSave } from './createSave'
import { commissionMetricOf } from './dailyCommissions'
import {
  addEmblem,
  ARTISAN_SOUL_EXTRA_CHANCE,
  EMBLEM_DEF,
  EMBLEM_IDS,
  emblemWorkshopExtraChance,
  equipWorkerEmblem,
} from './emblems'
import { MAIN_LOOT_CLAIMS_GOAL } from './mainChapter'
import { grantOpenedModules } from './moduleUnlock'
import { raceTalentOf } from './raceTalent'
import { spawnWorkerWith } from './recruit'
import { exchangeSupplyPack } from './supplyPack'
import { TECH_TREE } from './tech'
import { cycleOutputBonus } from './tools'
import { buyMarketGoldSupply } from './travelingMerchant'
import { WORKER_RACE_IDS } from './types'

describe('全站机制闭环校验（徽记 / 天赋 / 科技 / 委托）', () => {
  it('工匠之魂徽记在工坊周期结算中真实触发 +15% 额外产出概率且无佩戴时不污染主随机流', () => {
    const save = createSave()
    const w = spawnWorkerWith(save, 5)
    w.race = 'orc' // 兽人无 workshopExtra 天赋
    w.assignment = 'herbalism'

    // 未佩戴时概率为 0，且不会消耗 rngState
    const rngBefore = save.rngState
    expect(emblemWorkshopExtraChance(save, 'herbalism')).toBe(0)
    expect(cycleOutputBonus(save, 'herbalism', 1000)).toBe(0)
    expect(save.rngState).toBe(rngBefore)

    // 佩戴工匠之魂后概率为 15%，大样本统计稳定落在 (0, 1) 且接近 15%
    addEmblem(save, 'artisanSoul', 1)
    expect(equipWorkerEmblem(save, w.id, 'artisanSoul').ok).toBe(true)
    expect(emblemWorkshopExtraChance(save, 'herbalism')).toBeCloseTo(ARTISAN_SOUL_EXTRA_CHANCE, 6)

    let procs = 0
    const trials = 400
    for (let i = 0; i < trials; i++) {
      procs += cycleOutputBonus(save, 'herbalism', 1000 + i)
    }
    expect(procs).toBeGreaterThan(25)
    expect(procs).toBeLessThan(100)
  })

  it('日常委托 bountyOrExplore 在跨章重置 mainLootClaims 后仍保持单调递增不倒退', () => {
    const save = createSave()
    save.mainChapter = 1
    save.mainLootClaims = MAIN_LOOT_CLAIMS_GOAL - 1
    save.exploreCount = 5
    const beforeAdvance = commissionMetricOf(save, 'bountyOrExplore')

    // 击败第1章 Boss 进入第2章，mainLootClaims 归零
    save.mainChapter = 2
    save.mainLootClaims = 0
    const afterAdvance = commissionMetricOf(save, 'bountyOrExplore')
    expect(afterAdvance).toBeGreaterThan(beforeAdvance)
  })

  it('集市军需打包与常驻军需直购均推进 marketDeal 委托计数', () => {
    const save = createSave()
    grantOpenedModules(save, ['market'])
    save.gold = 1000
    addToBank(save, 'herb', 30)

    const m0 = commissionMetricOf(save, 'marketDeal')
    expect(exchangeSupplyPack(save, 'warChest').ok).toBe(true)
    expect(commissionMetricOf(save, 'marketDeal')).toBe(m0 + 1)

    expect(buyMarketGoldSupply(save, 'herbProbe').ok).toBe(true)
    expect(commissionMetricOf(save, 'marketDeal')).toBe(m0 + 2)
  })

  it('全部 8 枚徽记、20 种族天赋与 41 个科技节点均已完成实装', () => {
    expect(EMBLEM_IDS).toHaveLength(8)
    for (const id of EMBLEM_IDS) {
      expect(EMBLEM_DEF[id].label.length).toBeGreaterThan(0)
      expect(EMBLEM_DEF[id].effect.length).toBeGreaterThan(0)
    }
    expect(WORKER_RACE_IDS).toHaveLength(20)
    for (const race of WORKER_RACE_IDS) {
      const def = raceTalentOf(race)
      expect(def, `missing raceTalent for ${race}`).toBeTruthy()
      expect(def!.base).toBeGreaterThan(0)
    }
    expect(TECH_TREE.length).toBe(41)
    for (const node of TECH_TREE) {
      expect(node.implemented, `unimplemented tech node ${node.id}`).toBe(true)
    }
  })
})
