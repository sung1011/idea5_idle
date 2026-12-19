import { bankQty, takeFromBank } from './bank'
import { chipEnemyShield, COMBAT_LOG_CAP, isCombatLost, isCombatWon, isFighting } from './combat'
import { claimDungeonChest, dungeonEncounters } from './dungeon'
import { isDungeonEncounter } from './dungeonTables'
import { claimLoot } from './encounters'
import { isModuleUnlocked } from './moduleUnlock'
import { combatPhaseOf } from './march'
import { ITEM_DEF } from './tables'
import type { ActionResult, EnemyCombat, EnemyEncounter, PotionItemId, Save } from './types'

export const WARCRY_COOLDOWN_MS = 25_000
export const WARCRY_DURATION_MS = 5_000
export const WARCRY_SPD_MUL = 1.4

export function isCombatWarcryActive(combat: EnemyCombat | null | undefined, now: number): boolean {
  return !!combat && typeof combat.warcryUntil === 'number' && combat.warcryUntil > now
}

export function combatWarcryCooldownS(combat: EnemyCombat | null | undefined, now: number): number {
  if (!combat || typeof combat.warcryNextAt !== 'number' || combat.warcryNextAt <= now) return 0
  return Math.ceil((combat.warcryNextAt - now) / 1000)
}

/** 酋长战吼：25 秒冷却，全队 5 秒攻速 +40% 并立刻削减敌方 1 点护盾（可触发破防）。 */
export function triggerCombatWarcry(
  save: Save,
  encounterId: string,
  now = Date.now(),
): ActionResult {
  const enc = findBattleEncounter(save, encounterId)
  if (!enc || !enc.combat) return { ok: false, reason: '该场战斗尚未开始' }
  const combat = enc.combat
  if (combat.outcome || combatPhaseOf(combat) !== 'fighting') {
    return { ok: false, reason: '当前不在交战阶段' }
  }
  const cd = combatWarcryCooldownS(combat, now)
  if (cd > 0) return { ok: false, reason: `战吼冷却中（还剩 ${cd} 秒）` }
  const living = combat.workers.filter((w) => w.hp > 0)
  if (!living.length) return { ok: false, reason: '场上没有可激励的苦工' }

  combat.warcryUntil = now + WARCRY_DURATION_MS
  combat.warcryNextAt = now + WARCRY_COOLDOWN_MS
  // 立刻把场内存活苦工的剩余蓄力缩短，让点击瞬间就有提速手感
  for (const fighter of living) {
    if (fighter.nextActAt > now) {
      fighter.nextActAt = now + Math.max(120, Math.round((fighter.nextActAt - now) / WARCRY_SPD_MUL))
    }
  }
  const broke = chipEnemyShield(save, enc, 1, now)
  combat.logs.push({
    at: now,
    text: broke
      ? '酋长发出战吼！全队攻速 +40%，一举震碎敌方护盾！'
      : '酋长发出战吼！全队 5 秒攻速 +40%，震落敌方 1 点护盾！',
  })
  if (combat.logs.length > COMBAT_LOG_CAP) {
    combat.logs.splice(0, combat.logs.length - COMBAT_LOG_CAP)
  }
  return {
    ok: true,
    message: broke ? '战吼破盾！全队攻速 +40%' : '战吼生效：全队攻速 +40%，破盾 -1',
  }
}

export const COMBAT_EMERGENCY_POTIONS: readonly PotionItemId[] = [
  'salve',
  'brinkSalve',
  'clearMind',
  'tribeRain',
  'renewSoup',
]

export const COMBAT_EMERGENCY_HEAL_RATIO = 0.45
export const COMBAT_EMERGENCY_RAIN_RATIO = 0.55
export const COMBAT_EMERGENCY_MIN_HEAL = 10

export function bestCombatEmergencyPotion(
  save: Save,
): { itemId: PotionItemId; label: string; qty: number } | null {
  for (const id of COMBAT_EMERGENCY_POTIONS) {
    const qty = bankQty(save, id)
    if (qty >= 1) {
      return { itemId: id, label: ITEM_DEF[id].label, qty }
    }
  }
  return null
}

function findBattleEncounter(save: Save, encounterId: string): EnemyEncounter | null {
  for (const enc of save.encounters) {
    if (enc.kind === 'enemy' && enc.id === encounterId) return enc
  }
  if (save.dungeon?.encounters) {
    for (const enc of save.dungeon.encounters) {
      if (enc.kind === 'enemy' && enc.id === encounterId) return enc
    }
  }
  return null
}

/**
 * 战中急援投药：每场战斗限投 1 次库存回血药剂，给场上全部存活苦工回复 45%（部落甘霖 55%，保底 10 点）生命并同步回名册。
 */
export function useCombatEmergencyPotion(
  save: Save,
  encounterId: string,
  now = Date.now(),
): ActionResult {
  const enc = findBattleEncounter(save, encounterId)
  if (!enc || !enc.combat) return { ok: false, reason: '该场战斗尚未开始' }
  if (enc.combat.outcome || combatPhaseOf(enc.combat) !== 'fighting') {
    return { ok: false, reason: '当前不在交战阶段' }
  }
  if (enc.combat.emergencyPotionUsed) {
    return { ok: false, reason: '本场战斗已投过急援药剂' }
  }
  const living = enc.combat.workers.filter((w) => w.hp > 0)
  if (!living.length) return { ok: false, reason: '场上没有可救援的苦工' }
  const wounded = living.filter((w) => w.hp < w.hpMax)
  if (!wounded.length) return { ok: false, reason: '前线苦工当前满血无需急援' }

  const potion = bestCombatEmergencyPotion(save)
  if (!potion) return { ok: false, reason: '物资中没有可用回血药剂' }
  const took = takeFromBank(save, potion.itemId, 1)
  if (!took.ok) return took

  const ratio =
    potion.itemId === 'tribeRain' ? COMBAT_EMERGENCY_RAIN_RATIO : COMBAT_EMERGENCY_HEAL_RATIO
  let totalHealed = 0
  for (const fighter of living) {
    const amount = Math.max(COMBAT_EMERGENCY_MIN_HEAL, Math.ceil(fighter.hpMax * ratio))
    const nextHp = Math.min(fighter.hpMax, fighter.hp + amount)
    totalHealed += Math.max(0, nextHp - fighter.hp)
    fighter.hp = nextHp

    const roster = save.workers.find((w) => w.id === fighter.id)
    if (roster && roster.hp > 0) {
      roster.hp = Math.min(roster.hpMax, Math.max(roster.hp, nextHp))
    }
  }

  enc.combat.emergencyPotionUsed = true
  enc.combat.logs.push({
    at: now,
    text: `酋长投出${potion.label}急援，前线合计恢复 ${totalHealed} 点生命！`,
  })
  if (enc.combat.logs.length > COMBAT_LOG_CAP) {
    enc.combat.logs.splice(0, enc.combat.logs.length - COMBAT_LOG_CAP)
  }
  return {
    ok: true,
    message: `投出${potion.label}：前线恢复 ${totalHealed} 生命`,
  }
}

/** 当前悬赏板 + 地牢共有多少份已打完尚未领取的战利品 / 宝箱。 */
export function unclaimedPveLootCount(save: Save): number {
  let count = 0
  for (const enc of save.encounters ?? []) {
    if (enc.kind !== 'enemy' || enc.lootClaimed) continue
    if (!isFighting(enc) && isCombatWon(enc)) count += 1
  }
  if (isModuleUnlocked(save, 'dungeon')) {
    for (const enc of dungeonEncounters(save)) {
      if (enc.kind !== 'enemy' || enc.lootClaimed) continue
      if (!isFighting(enc) && isDungeonEncounter(enc) && (isCombatWon(enc) || isCombatLost(enc))) {
        count += 1
      }
    }
  }
  return count
}

/** 一键领取悬赏板与地牢全部可领战利品和宝箱。 */
export function claimAllPveLoot(save: Save): ActionResult {
  let claimed = 0
  // Iterate backwards or safely over snapshot indices since Boss claim can refresh encounters
  for (let pass = 0; pass < 8; pass += 1) {
    let hitIndex = -1
    for (let i = 0; i < save.encounters.length; i += 1) {
      const enc = save.encounters[i]
      if (!enc || enc.kind !== 'enemy' || enc.lootClaimed) continue
      if (!isFighting(enc) && isCombatWon(enc)) {
        hitIndex = i
        break
      }
    }
    if (hitIndex < 0) break
    const res = claimLoot(save, hitIndex)
    if (!res.ok) break
    claimed += 1
  }

  if (isModuleUnlocked(save, 'dungeon')) {
    for (const enc of dungeonEncounters(save)) {
      if (enc.kind !== 'enemy' || enc.lootClaimed) continue
      if (!isFighting(enc) && isDungeonEncounter(enc) && (isCombatWon(enc) || isCombatLost(enc))) {
        if (claimDungeonChest(save, enc.id).ok) claimed += 1
      }
    }
  }

  if (claimed <= 0) return { ok: false, reason: '当前没有可领的战利品' }
  return { ok: true, message: `一键领回 ${claimed} 份战利品！` }
}
