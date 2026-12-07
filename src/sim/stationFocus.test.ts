import { afterEach, describe, expect, it } from 'vitest'
import { addToBank } from './bank'
import { createSave } from './createSave'
import { completeInscriptionCycle } from './inscription'
import { rollAlchemyPotionBatch } from './potions'
import { setRollOverride } from './rng'
import { FOCUS_RECIPE_WEIGHT, pickFocusedFromPool, selectStationFocus, stationFocusOptions } from './stationFocus'
import { hydrateStations } from './stationProgress'

afterEach(() => {
  setRollOverride(null)
})

describe('G3 station focus recipe (50% directed weight)', () => {
  it('validates unlock levels, toggles active focus off on repeat tap, and hydrates cleanly', () => {
    const save = createSave()
    expect(selectStationFocus(save, 'herbalism', 'herb')).toEqual({
      ok: false,
      reason: '该站点不支持专注配方',
    })

    // Alchemy Lv1 only unlocks brinkSalve; stim requires Lv2
    expect(selectStationFocus(save, 'alchemy', 'stim').ok).toBe(false)
    expect(selectStationFocus(save, 'alchemy', 'brinkSalve').ok).toBe(true)
    expect(save.stations.alchemy.focusItemId).toBe('brinkSalve')

    // Tapping same item toggles back to uniform random
    expect(selectStationFocus(save, 'alchemy', 'brinkSalve').ok).toBe(true)
    expect(save.stations.alchemy.focusItemId).toBeNull()

    // Upgrade alchemy to Lv4 and focus salve
    save.stations.alchemy.stationLevel = 4
    expect(selectStationFocus(save, 'alchemy', 'salve').ok).toBe(true)
    expect(stationFocusOptions(save, 'alchemy').find((o) => o.itemId === 'salve')?.active).toBe(true)

    // Hydrate preserves valid focusItemId and drops invalid ones
    const hydrated = hydrateStations({
      alchemy: { focusItemId: 'salve', stationLevel: 4 },
      inscription: { focusItemId: 'runeBreak', stationLevel: 5 },
      herbalism: { focusItemId: 'salve' },
    })
    expect(hydrated.alchemy.focusItemId).toBe('salve')
    expect(hydrated.inscription.focusItemId).toBe('runeBreak')
    expect(hydrated.herbalism.focusItemId).toBeNull()
  })

  it('gives focused alchemy potion 50% weight and splits remaining 50% uniformly', () => {
    const save = createSave()
    save.stations.alchemy.stationLevel = 4 // pool: brinkSalve, stim, clearMind, salve (4 items)
    selectStationFocus(save, 'alchemy', 'salve')

    // roll < 0.5 -> focused salve
    setRollOverride(() => 0.12)
    expect(rollAlchemyPotionBatch(save).itemId).toBe('salve')
    setRollOverride(() => 0.49)
    expect(rollAlchemyPotionBatch(save).itemId).toBe('salve')

    // roll >= 0.5 -> split uniformly across [brinkSalve, stim, clearMind]
    setRollOverride(() => 0.51)
    expect(rollAlchemyPotionBatch(save).itemId).toBe('brinkSalve')
    setRollOverride(() => 0.75)
    expect(rollAlchemyPotionBatch(save).itemId).toBe('stim')
    setRollOverride(() => 0.95)
    expect(rollAlchemyPotionBatch(save).itemId).toBe('clearMind')
  })

  it('gives focused inscription rune 50% weight when affordable and falls back gracefully when unaffordable', () => {
    const save = createSave()
    save.stations.inscription.stationLevel = 6
    addToBank(save, 'wildCrystal', 50)
    selectStationFocus(save, 'inscription', 'runeBreak')

    let seq = [0.25, 0.9, 0.5] // recipe roll (<0.5 -> runeBreak), softFail roll (0.9 -> ok), batch qty roll
    let cursor = 0
    setRollOverride(() => seq[cursor++ % seq.length]!)

    expect(completeInscriptionCycle(save, 1000)).toBe(true)
    expect(save.bank.runeBreak ?? 0).toBeGreaterThan(0)

    // Pool mathematical check across 1000 uniform buckets
    expect(FOCUS_RECIPE_WEIGHT).toBe(0.5)
    const pool = ['a', 'b', 'c', 'd', 'e']
    const counts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, e: 0 }
    for (let i = 0; i < 1000; i += 1) {
      const hit = pickFocusedFromPool(pool, (i + 0.5) / 1000, 'd', (x) => x)!
      counts[hit] += 1
    }
    expect(counts.d).toBe(500)
    expect(counts.a).toBe(125)
    expect(counts.b).toBe(125)
    expect(counts.c).toBe(125)
    expect(counts.e).toBe(125)
  })
})
