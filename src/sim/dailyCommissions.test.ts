import { describe, expect, it } from 'vitest'
import { createSave } from './createSave'
import {
  claimableDailyCommissionCount,
  claimDailyCommission,
  COMMISSION_BONUS_DIAMONDS,
  COMMISSION_BONUS_STEP,
  COMMISSION_REFRESH_COOLDOWN_S,
  dailyCommissionBonusProgress,
  dailyCommissionViews,
  refreshDailyCommissions,
} from './dailyCommissions'

describe('G7 Tribal Daily Commission Board & early station unlocks', () => {
  it('initializes 3 distinct commissions without altering save.rngState', () => {
    const save = createSave()
    const rngBefore = save.rngState
    const views = dailyCommissionViews(save)
    expect(views).toHaveLength(3)
    expect(save.rngState).toBe(rngBefore)
    expect(claimableDailyCommissionCount(save)).toBe(0)
  })

  it('tracks live progress, claims rewards + 3-order diamond bonus, and immediately replenishes the slot', () => {
    const save = createSave()
    for (let round = 1; round <= COMMISSION_BONUS_STEP; round += 1) {
      const slot = save.dailyCommissions!.slots[0]!
      // Advance the underlying metric past baseline + target
      if (slot.kind === 'stationCycles') {
        save.stations[slot.stationId ?? 'herbalism'].completed += slot.target
      } else if (slot.kind === 'totalCycles') {
        save.stations.herbalism.completed += slot.target
      } else if (slot.kind === 'combatDepart') {
        save.departCount += slot.target
      } else if (slot.kind === 'marketDeal') {
        save.guideQuestStats.marketDeals += slot.target
      } else {
        save.exploreCount += slot.target
      }

      expect(claimableDailyCommissionCount(save)).toBeGreaterThanOrEqual(1)
      const goldBefore = save.gold
      const diaBefore = save.diamonds
      const res = claimDailyCommission(save, slot.id)
      expect(res.ok).toBe(true)
      expect(save.gold).toBe(goldBefore + slot.gold)
      const expectedDia =
        slot.diamonds + (round === COMMISSION_BONUS_STEP ? COMMISSION_BONUS_DIAMONDS : 0)
      expect(save.diamonds).toBe(diaBefore + expectedDia)
      expect(save.dailyCommissions!.slots[0]!.id).not.toBe(slot.id)
    }
    expect(dailyCommissionBonusProgress(save).completedTotal).toBe(COMMISSION_BONUS_STEP)
    expect(dailyCommissionBonusProgress(save).step).toBe(0)
  })

  it('supports free manual refresh with a 30s cooldown', () => {
    const save = createSave()
    const oldIds = dailyCommissionViews(save).map((r) => r.id)
    expect(refreshDailyCommissions(save).ok).toBe(true)
    const newIds = dailyCommissionViews(save).map((r) => r.id)
    expect(newIds).not.toEqual(oldIds)

    expect(refreshDailyCommissions(save).ok).toBe(false)
    save.elapsedS += COMMISSION_REFRESH_COOLDOWN_S
    expect(refreshDailyCommissions(save).ok).toBe(true)
  })
})
