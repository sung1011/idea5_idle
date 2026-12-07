import { describe, expect, it } from 'vitest'
import { addToBank, bankQty } from './bank'
import { beginEnemyCombat, stepEnemyCombat } from './combat'
import {
  claimAllPveLoot,
  unclaimedPveLootCount,
  useCombatEmergencyPotion,
} from './combatAid'
import { createSave } from './createSave'
import { grantOpenedModules } from './moduleUnlock'
import { spawnWorker } from './recruit'
import { keepStationsOpen } from './stationUnlock'
import type { EnemyEncounter } from './types'

describe('G4 fast PVE combat, mid-combat emergency potion, and 1-click loot claim', () => {
  it('finishes mid-tier minion combat in ~1 minute instead of 10+ minutes', () => {
    const save = keepStationsOpen(createSave())
    const w1 = spawnWorker(save)
    const w2 = spawnWorker(save)
    w1.qualityTier = 5
    w2.qualityTier = 5
    w1.hp = 108
    w1.hpMax = 108
    w2.hp = 108
    w2.hpMax = 108

    const enc = save.encounters.find((e): e is EnemyEncounter => e.kind === 'enemy')!
    const start = 100_000
    const combat = beginEnemyCombat(enc, [w1, w2], start, 1, undefined, save)
    stepEnemyCombat(save, enc, combat.timeoutAt)

    expect(combat.outcome).toBe('win')
    const lastAt = combat.logs[combat.logs.length - 1]?.at ?? combat.timeoutAt
    const durationS = (lastAt - start) / 1000
    expect(durationS).toBeLessThanOrEqual(120)
  })

  it('heals living fighters once per battle via useCombatEmergencyPotion and syncs worker HP', () => {
    const save = keepStationsOpen(createSave())
    const w1 = spawnWorker(save)
    const enc = save.encounters.find((e): e is EnemyEncounter => e.kind === 'enemy')!
    const combat = beginEnemyCombat(enc, [w1], 50_000, 1, undefined, save)
    combat.phase = 'fighting'
    combat.workers[0]!.hp = 4
    w1.hp = 4

    // Without potion in bank -> fails
    expect(useCombatEmergencyPotion(save, enc.id, 51_000).ok).toBe(false)

    addToBank(save, 'salve', 2)
    const res = useCombatEmergencyPotion(save, enc.id, 51_000)
    expect(res.ok).toBe(true)
    expect(bankQty(save, 'salve')).toBe(1)
    expect(combat.workers[0]!.hp).toBeGreaterThan(4)
    expect(w1.hp).toBe(combat.workers[0]!.hp)
    expect(combat.emergencyPotionUsed).toBe(true)

    // Second toss in same fight is blocked
    expect(useCombatEmergencyPotion(save, enc.id, 52_000).ok).toBe(false)
    expect(bankQty(save, 'salve')).toBe(1)
  })

  it('counts unclaimed PVE loot across Battlefield and Dungeon and claims all in 1 click', () => {
    const save = keepStationsOpen(createSave())
    grantOpenedModules(save, ['dungeon'])
    const enc = save.encounters.find((e): e is EnemyEncounter => e.kind === 'enemy')!
    const w1 = spawnWorker(save)
    const combat = beginEnemyCombat(enc, [w1], 10_000, 1, undefined, save)
    combat.outcome = 'win'
    combat.phase = undefined
    combat.returning = []
    w1.assignment = null

    const dng = save.dungeon.encounters[0]!
    const dngCombat = beginEnemyCombat(dng, [w1], 20_000, 1, undefined, save)
    dngCombat.outcome = 'win'
    dngCombat.phase = undefined
    dngCombat.returning = []
    dng.dungeonPhaseReached = 3

    expect(unclaimedPveLootCount(save)).toBe(2)
    const goldBefore = save.gold
    const diaBefore = save.diamonds

    const claimed = claimAllPveLoot(save)
    expect(claimed.ok).toBe(true)
    expect(unclaimedPveLootCount(save)).toBe(0)
    expect(save.gold + save.diamonds).toBeGreaterThan(goldBefore + diaBefore)
  })
})
