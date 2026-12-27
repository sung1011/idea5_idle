import { describe, expect, it } from 'vitest'
import { addToBank, bankQty } from './bank'
import { actIntervalMs, beginEnemyCombat, stepEnemyCombat } from './combat'
import { triggerCombatWarcry } from './combatAid'
import { createSave } from './createSave'
import { addEmblem, equipWorkerEmblem } from './emblems'
import { claimGuideQuest, guideQuestView } from './guideQuest'
import { recruitWorker, spawnWorkerWith } from './recruit'
import {
  exchangeSupplyPack,
  packableSurplusPotionTotal,
  SURPLUS_POTION_KEEP_EACH,
} from './supplyPack'
import { ticks } from './tick'
import { challengeTrialFloor, TRIAL_TOWER_UNLOCK_LEVEL, trialFloorPreview, trialWorkerPower } from './trialTower'
import { dispatchManualRound } from './workshopDispatch'
import type { EnemyEncounter } from './types'

describe('数值节奏与战斗/经济公式回归（Lv1~Lv20 仿真校验）', () => {
  it('酋长战吼与疾风步徽记真实缩短苦工出手间隔，不会方向倒置', () => {
    const save = createSave()
    const w = spawnWorkerWith(save, 5)
    w.race = 'orc'
    addEmblem(save, 'swiftWind', 1)
    expect(equipWorkerEmblem(save, w.id, 'swiftWind').ok).toBe(true)

    const enc = save.encounters.find((e): e is EnemyEncounter => e.kind === 'enemy')!
    const t0 = 100_000
    beginEnemyCombat(enc, [w], t0, 1, undefined, save)
    const fightAt = (enc.combat!.phaseEndsAt ?? t0) + 100
    stepEnemyCombat(save, enc, fightAt)
    const fighter = enc.combat!.workers[0]!
    const baseMs = actIntervalMs(fighter.spd)

    // 触发战吼后，推进到苦工完成一次出手，校验新 nextActAt 间隔明显短于 baseMs
    expect(triggerCombatWarcry(save, enc.id, fightAt).ok).toBe(true)
    const strikeAt = fighter.nextActAt
    stepEnemyCombat(save, enc, strikeAt)
    const nextInterval = fighter.nextActAt - strikeAt
    expect(nextInterval).toBeLessThan(baseMs)
    expect(nextInterval).toBeGreaterThanOrEqual(500)
  })

  it('试炼塔战力按 DPS 随品质单调攀升，且 1 档白工三人组无法白嫖第 1 层', () => {
    const save = createSave()
    save.knightLevel = TRIAL_TOWER_UNLOCK_LEVEL
    // 用相同无战斗天赋种族对比 1~10 档严格递增
    const powers: number[] = []
    for (let tier = 1; tier <= 10; tier++) {
      const w = spawnWorkerWith(save, tier as 1)
      w.race = 'goblin'
      powers.push(trialWorkerPower(w, save))
    }
    for (let i = 1; i < powers.length; i++) {
      expect(powers[i], `T${i + 1} power > T${i}`).toBeGreaterThan(powers[i - 1]!)
    }

    // 3 名白档 1 级苦工不应通过第 1 层
    const whites = [spawnWorkerWith(save, 1), spawnWorkerWith(save, 1), spawnWorkerWith(save, 1)]
    whites.forEach((w) => {
      w.race = 'goblin'
    })
    const f1 = challengeTrialFloor(save, whites.map((w) => w.id), 1_760_000_000_000)
    expect(f1.ok).toBe(true)
    expect(f1.won).toBe(false)
    expect(trialFloorPreview(1, 1_760_000_000_000).recommendPower).toBeGreaterThanOrEqual(210)
  })

  it('余药提纯只消耗每种 10 瓶以上的溢出药剂，安全库存永不被抽干', () => {
    const save = createSave()
    addToBank(save, 'salve', 25) // 可回收 15
    addToBank(save, 'stim', 18) // 可回收 8
    addToBank(save, 'renewSoup', 9) // 低于安全线 10，可回收 0
    expect(packableSurplusPotionTotal(save)).toBe(23)

    const goldBefore = save.gold
    const res = exchangeSupplyPack(save, 'potionPack')
    expect(res.ok).toBe(true)
    expect(save.emblemDust).toBe(2)
    expect(save.gold).toBe(goldBefore + 80)
    expect(bankQty(save, 'salve')).toBeGreaterThanOrEqual(SURPLUS_POTION_KEEP_EACH)
    expect(bankQty(save, 'stim')).toBeGreaterThanOrEqual(SURPLUS_POTION_KEEP_EACH)
    expect(bankQty(save, 'renewSoup')).toBe(9)
    expect(packableSurplusPotionTotal(save)).toBe(3)
  })

  it('无头开荒仿真：从空档起航顺利推至 Lv4+，无负资产且零停滞', () => {
    let save = createSave()
    expect(recruitWorker(save).ok).toBe(true)
    expect(recruitWorker(save).ok).toBe(true)

    for (let step = 0; step < 120; step++) {
      for (let g = 0; g < 5; g++) {
        const q = guideQuestView(save)
        if (!q?.claimable) break
        claimGuideQuest(save)
      }
      while ((save.stations.herbalism.manualRounds ?? 0) < 2) {
        if (!dispatchManualRound(save, 'herbalism').ok) break
      }
      save = ticks(save, 30)
      expect(save.gold).toBeGreaterThanOrEqual(0)
      expect(save.diamonds).toBeGreaterThanOrEqual(0)
    }
    expect(save.knightLevel).toBeGreaterThanOrEqual(4)
    expect(bankQty(save, 'herb')).toBeGreaterThan(20)
  })
})
