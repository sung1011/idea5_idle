import { describe, expect, it } from 'vitest'
import { createSave } from './createSave'
import { beginEnemyCombat, isCombatStunned, stepEnemyCombat } from './combat'
import {
  combatWarcryCooldownS,
  isCombatWarcryActive,
  triggerCombatWarcry,
  WARCRY_COOLDOWN_MS,
  WARCRY_DURATION_MS,
} from './combatAid'
import { spawnWorkerWith } from './recruit'
import type { EnemyEncounter } from './types'

describe('酋长战吼（战中微操）', () => {
  it('开启战吼后全队进入5秒加速并削减1点护盾，护盾归零时立刻触发破防且进入25秒冷却', () => {
    const save = createSave()
    const w = spawnWorkerWith(save, 3)
    const enc = save.encounters.find((e): e is EnemyEncounter => e.kind === 'enemy')!
    const t0 = 100_000
    beginEnemyCombat(enc, [w], t0, 1, undefined, save)
    enc.combat!.shield = 1
    const fightAt = (enc.combat!.phaseEndsAt ?? t0) + 100
    stepEnemyCombat(save, enc, fightAt)

    const res = triggerCombatWarcry(save, enc.id, fightAt)
    expect(res.ok).toBe(true)
    expect(isCombatWarcryActive(enc.combat, fightAt + 1000)).toBe(true)
    expect(isCombatWarcryActive(enc.combat, fightAt + WARCRY_DURATION_MS + 10)).toBe(false)
    expect(isCombatStunned(enc.combat!, fightAt + 50)).toBe(true)
    expect(combatWarcryCooldownS(enc.combat, fightAt + 1000)).toBe(Math.ceil((WARCRY_COOLDOWN_MS - 1000) / 1000))

    // 冷却期内不可重复施放
    expect(triggerCombatWarcry(save, enc.id, fightAt + 5000).ok).toBe(false)
  })
})
