import { describe, expect, it } from 'vitest'
import { createSave } from './createSave'
import { grantOpenedModules } from './moduleUnlock'
import { spawnWorker } from './recruit'
import { DRUM_BOOST_SECONDS, drumBoostStation, tapWorkshopStation } from './stations'
import { keepStationsOpen } from './stationUnlock'
import { autoLineQuota, autoLineQuotaHint, dispatchManualRound, MANUAL_QUEUE_MAX, toggleStationAuto } from './workshopDispatch'

describe('G1 workshop dispatch & war-drum boost', () => {
  it('skips wounded camp workers so full-HP workers behind them dispatch immediately', () => {
    const save = createSave()
    const wounded = spawnWorker(save)
    const healthy = spawnWorker(save)
    wounded.hp = Math.max(1, wounded.hpMax - 3)

    expect(dispatchManualRound(save, 'herbalism')).toEqual({ ok: true })
    expect(wounded.assignment).toBeNull()
    expect(healthy.assignment).toBe('herbalism')
  })

  it('expands autoLineQuota from 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 across Knight milestones', () => {
    const save = createSave()
    expect(autoLineQuota(save)).toBe(0)

    grantOpenedModules(save, ['alchemy'])
    expect(autoLineQuota(save)).toBe(1)

    keepStationsOpen(save)
    grantOpenedModules(save, ['tech'])
    expect(autoLineQuota(save)).toBe(2)
    expect(autoLineQuotaHint(save)).toContain('Lv12')

    save.knightLevel = 12
    expect(autoLineQuota(save)).toBe(3)
    expect(autoLineQuotaHint(save)).toContain('Lv15')

    save.knightLevel = 15
    expect(autoLineQuota(save)).toBe(4)
    expect(autoLineQuotaHint(save)).toContain('Lv18')

    save.knightLevel = 18
    expect(autoLineQuota(save)).toBe(5)
    expect(autoLineQuotaHint(save)).toContain('Lv22')

    save.knightLevel = 22
    expect(autoLineQuota(save)).toBe(6)
    expect(autoLineQuotaHint(save)).toContain('六站已满编')

    for (const id of ['herbalism', 'alchemy', 'hunting', 'cooking', 'mining', 'inscription'] as const) {
      expect(toggleStationAuto(save, id)).toEqual({ ok: true })
      expect(save.stations[id].auto).toBe(true)
    }
  })

  it('boosts busy manual (even at 5/5 queue) and auto stations with war-drum taps', () => {
    const save = keepStationsOpen(createSave())
    const w1 = spawnWorker(save)
    const w2 = spawnWorker(save)
    expect(w1).toBeTruthy()
    expect(w2).toBeTruthy()

    // Manual station at 5/5 queue: tapping still succeeds and drum-boosts progress without error!
    expect(dispatchManualRound(save, 'herbalism')).toEqual({ ok: true })
    save.stations.herbalism.manualRounds = MANUAL_QUEUE_MAX
    save.stations.herbalism.progress = 0.1
    const tapAtCap = tapWorkshopStation(save, 'herbalism', 1000)
    expect(tapAtCap).toEqual({ ok: true })
    expect(save.stations.herbalism.progress).toBeGreaterThan(0.1)

    // Auto station: tapping boosts progress without cancelling auto mode, and finishes cycles at >= 1
    expect(toggleStationAuto(save, 'hunting')).toEqual({ ok: true })
    w2.assignment = 'hunting'
    let cycles = 0
    for (let i = 0; i < 30; i += 1) {
      const res = drumBoostStation(save, 'hunting', 1000 + i * 50, () => {
        cycles += 1
      })
      expect(res.ok).toBe(true)
      if (cycles > 0) break
    }
    expect(DRUM_BOOST_SECONDS).toBeGreaterThan(0)
    expect(cycles).toBe(1)
    expect(Object.values(save.bank).reduce((sum, n) => sum + (n ?? 0), 0)).toBeGreaterThan(0)
    expect(save.stations.hunting.auto).toBe(true)
  })
})
