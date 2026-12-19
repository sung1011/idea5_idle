import { describe, expect, it } from 'vitest'
import { addToBank, bankQty } from './bank'
import { createSave } from './createSave'
import {
  addEmblem,
  emblemAttackMul,
  emblemSpeedMul,
  emblemStock,
  emblemTakenMul,
  equipWorkerEmblem,
  forgeEmblem,
  unequipWorkerEmblem,
  workerEmblemSlots,
  workerEmblemsOf,
} from './emblems'
import { fuseWorkers } from './fuse'
import { spawnWorkerWith } from './recruit'
import { exchangeSupplyPack, packableMaterialTotal } from './supplyPack'
import {
  canSweepTrialTower,
  challengeTrialFloor,
  currentTrialAffixes,
  sweepTrialTower,
  TRIAL_TOWER_UNLOCK_LEVEL,
} from './trialTower'

describe('三期玩法：常驻部落徽记 + 军需打包台 + 每周词缀部落试炼塔', () => {
  it('W1：紫档开1槽、金档开2槽，支持锻造、装卸与战斗乘区，且合成前自动退回徽记', () => {
    const save = createSave()
    save.guideQuestStep = 99
    save.emblemDust = 2
    const forged = forgeEmblem(save)
    expect(forged.ok).toBe(true)
    expect(forged.emblemId).toBeTruthy()
    expect(save.emblemDust).toBe(1)

    const white = spawnWorkerWith(save, 1)
    expect(workerEmblemSlots(white)).toBe(0)
    expect(equipWorkerEmblem(save, white.id, forged.emblemId!).ok).toBe(false)

    const purpleA = spawnWorkerWith(save, 5)
    const purpleB = spawnWorkerWith(save, 5)
    expect(workerEmblemSlots(purpleA)).toBe(1)
    addEmblem(save, 'titanStrike', 1)
    addEmblem(save, 'ironBulwark', 1)
    addEmblem(save, 'berserkFury', 1)

    expect(equipWorkerEmblem(save, purpleA.id, 'titanStrike').ok).toBe(true)
    expect(emblemAttackMul(purpleA)).toBeCloseTo(1.22, 4)
    expect(equipWorkerEmblem(save, purpleA.id, 'ironBulwark').ok).toBe(false) // 槽满

    expect(unequipWorkerEmblem(save, purpleA.id, 'titanStrike').ok).toBe(true)
    expect(equipWorkerEmblem(save, purpleA.id, 'ironBulwark').ok).toBe(true)
    expect(emblemTakenMul(purpleA)).toBeCloseTo(0.8, 4)

    const gold = spawnWorkerWith(save, 9)
    expect(workerEmblemSlots(gold)).toBe(2)
    expect(equipWorkerEmblem(save, gold.id, 'berserkFury').ok).toBe(true)
    expect(emblemSpeedMul(gold, 20, 100)).toBeCloseTo(1.35, 4)

    // 合成自动退回已佩戴徽记，不会吞装备
    const beforeStock = emblemStock(save, 'ironBulwark')
    const fused = fuseWorkers(save, purpleA.id, purpleB.id)
    expect(fused.ok).toBe(true)
    expect(emblemStock(save, 'ironBulwark')).toBe(beforeStock + 1)
    expect(workerEmblemsOf(purpleA)).toHaveLength(0)
  })

  it('W3：集市军需打包台批量消耗溢出的低阶素材兑换重铸粉与血统锁定符，锁定符100%继承主种族', () => {
    const save = createSave()
    save.guideQuestStep = 99
    addToBank(save, 'herb', 40)
    addToBank(save, 'meat', 30)
    expect(packableMaterialTotal(save)).toBe(70)

    const r1 = exchangeSupplyPack(save, 'dustPack')
    expect(r1.ok).toBe(true)
    expect(save.emblemDust).toBe(3)
    expect(bankQty(save, 'herb')).toBe(22)

    const r2 = exchangeSupplyPack(save, 'bloodlineLock')
    expect(r2.ok).toBe(true)
    expect(save.bloodlineLocks).toBe(1)

    // 勾选锁血统后合成 100% 保留主苦工种族
    save.fuseLockBloodline = true
    const a = spawnWorkerWith(save, 2)
    const b = spawnWorkerWith(save, 2)
    a.race = 'orc'
    b.race = 'troll'
    const res = fuseWorkers(save, a.id, b.id)
    expect(res.ok).toBe(true)
    expect(save.bloodlineLocks).toBe(0)
    const newborn = save.workers[save.workers.length - 1]
    expect(newborn.race).toBe('orc')
  })

  it('W2：部落试炼塔每周轮换2条词缀，支持配队首通领奖与每日扫荡', () => {
    const save = createSave()
    save.knightLevel = TRIAL_TOWER_UNLOCK_LEVEL
    const affixes = currentTrialAffixes(1_760_000_000_000)
    expect(affixes).toHaveLength(2)

    const w1 = spawnWorkerWith(save, 7)
    const w2 = spawnWorkerWith(save, 7)
    const now = 1_760_000_000_000
    const diaBefore = save.diamonds
    const res = challengeTrialFloor(save, [w1.id, w2.id], now)
    expect(res.ok).toBe(true)
    expect(res.won).toBe(true)
    expect(save.trialTower?.highestFloor).toBe(1)
    expect(save.diamonds).toBeGreaterThan(diaBefore)
    expect(save.emblemDust).toBeGreaterThanOrEqual(1)

    expect(canSweepTrialTower(save, now)).toBe(true)
    const sw = sweepTrialTower(save, now)
    expect(sw.ok).toBe(true)
    expect(canSweepTrialTower(save, now)).toBe(false)
    expect(sweepTrialTower(save, now).ok).toBe(false)
  })
})
