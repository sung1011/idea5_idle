import { afterEach, describe, expect, it } from 'vitest'
import { assignWorker } from './assign'
import { WORKER_COMBAT_BY_TIER } from './combat'
import { createSave } from './createSave'
import {
  MIN_BATCH_WORKFORCE,
  batchFusePairCount,
  batchFuseRestWorkers,
  fuseWorkers,
  rollFuseWorkerRace,
} from './fuse'
import { mainlineStepOf } from './mainlineQuest'
import { FUSE_ZEAL_DURATION_S, FUSE_ZEAL_SPEED_MUL } from './potions'
import { currentSpeed, stationLiveEfficiencyMul } from './query'
import { spawnWorkerWith } from './recruit'
import { setRollOverride } from './rng'
import { keepStationsOpen } from './stationUnlock'
import { ticks } from './tick'
import { AUTO_QUALITY_SPEED_STEP, autoQualitySpeedMul } from './workshopDispatch'

afterEach(() => {
  setRollOverride(null)
})

describe('G2 worker fuse positive feedback & 10-tier scaling', () => {
  it('spawns full-HP workers with 120s zeal buff after potionUse tutorial, while keeping 1 HP during tutorial', () => {
    const tut = keepStationsOpen(createSave())
    tut.guideQuestStep = mainlineStepOf('fuse')
    const ta = spawnWorkerWith(tut, 1)
    const tb = spawnWorkerWith(tut, 1)
    expect(fuseWorkers(tut, ta.id, tb.id).ok).toBe(true)
    expect(tut.workers[0]!.hp).toBe(1)

    const live = keepStationsOpen(createSave())
    live.guideQuestStep = mainlineStepOf('potionUse') + 1
    live.elapsedS = 50
    const a = spawnWorkerWith(live, 1)
    const b = spawnWorkerWith(live, 1)
    expect(fuseWorkers(live, a.id, b.id).ok).toBe(true)
    const fused = live.workers[0]!
    expect(fused.hp).toBe(fused.hpMax)
    expect(fused.hp).toBeGreaterThanOrEqual(WORKER_COMBAT_BY_TIER[2].hp)
    expect(fused.potion?.zealUntil).toBe(50 + FUSE_ZEAL_DURATION_S)

    // Verify zeal buff multiplies workshop speed by 1.3x and expires after 120s
    assignWorker(live, fused.id, 'herbalism')
    const speedWithZeal = currentSpeed(live, 'herbalism')
    expect(stationLiveEfficiencyMul(live, 'herbalism')).toBeCloseTo(FUSE_ZEAL_SPEED_MUL, 5)
    const expired = ticks(live, FUSE_ZEAL_DURATION_S + 1)
    // Re-assign to measure base speed without zeal
    const postWorker = expired.workers[0]!
    postWorker.hp = postWorker.hpMax
    postWorker.fatigueDebt = 0
    assignWorker(expired, postWorker.id, 'herbalism')
    expect(speedWithZeal / currentSpeed(expired, 'herbalism')).toBeCloseTo(FUSE_ZEAL_SPEED_MUL, 5)
  })

  it('prioritizes inheriting parent bloodlines (80%) while preserving 20% pool mutation in a single roll', () => {
    const save = createSave()
    save.unlockedWorkerRaces = ['orc', 'troll', 'tauren', 'bloodElf', 'goblin']

    setRollOverride(() => 0.25)
    expect(rollFuseWorkerRace(save, 'bloodElf', 'goblin')).toBe('bloodElf')

    setRollOverride(() => 0.75)
    expect(rollFuseWorkerRace(save, 'bloodElf', 'goblin')).toBe('goblin')

    setRollOverride(() => 0.01)
    expect(rollFuseWorkerRace(save, 'bloodElf', 'goblin')).toBe('orc')

    setRollOverride(() => 0.99)
    expect(rollFuseWorkerRace(save, 'bloodElf', 'goblin')).toBe('goblin')
  })

  it('batch-fuses idle camp pairs while protecting the 6-worker minimum workforce floor', () => {
    const save = keepStationsOpen(createSave())
    save.guideQuestStep = mainlineStepOf('potionUse') + 2
    setRollOverride(() => 0.95) // no jackpot

    for (let i = 0; i < 10; i++) {
      const w = spawnWorkerWith(save, 1)
      w.hp = w.hpMax
    }
    expect(batchFusePairCount(save)).toBe(4) // 10 - 6 = 4 merges max
    const res = batchFuseRestWorkers(save)
    expect(res.ok).toBe(true)
    expect(save.workers).toHaveLength(MIN_BATCH_WORKFORCE)
    expect(save.workers.every((w) => w.hp === w.hpMax)).toBe(true)
    expect(batchFusePairCount(save)).toBe(0)
    expect(batchFuseRestWorkers(save).ok).toBe(false)
  })

  it('scales auto-line speed by +8%/tier without altering manual-line speed, and curves 10-tier combat stats', () => {
    expect(WORKER_COMBAT_BY_TIER[1]).toEqual({ hp: 24, atk: 4, spd: 5 })
    expect(WORKER_COMBAT_BY_TIER[2].atk / WORKER_COMBAT_BY_TIER[2].spd).toBeCloseTo(1.5, 5)
    expect(WORKER_COMBAT_BY_TIER[10]).toEqual({ hp: 560, atk: 72, spd: 2 })

    const save = keepStationsOpen(createSave())
    const high = spawnWorkerWith(save, 6) // Orange tier 6 -> +40% auto speed
    high.hp = high.hpMax
    assignWorker(save, high.id, 'herbalism')

    save.stations.herbalism.auto = false
    const manualSpeed = currentSpeed(save, 'herbalism')
    expect(autoQualitySpeedMul(save, 'herbalism')).toBe(1)

    save.stations.herbalism.auto = true
    const autoSpeed = currentSpeed(save, 'herbalism')
    const expectedMul = 1 + 5 * AUTO_QUALITY_SPEED_STEP
    expect(autoQualitySpeedMul(save, 'herbalism')).toBeCloseTo(expectedMul, 5)
    expect(autoSpeed / manualSpeed).toBeCloseTo(expectedMul, 5)
    expect(stationLiveEfficiencyMul(save, 'herbalism')).toBeCloseTo(expectedMul, 5)
  })
})
