import { bankQty, takeFromBank } from './bank'
import { roll01 } from './rng'
import type { ActionResult, ItemId, Save, Worker } from './types'

export const EMBLEM_IDS = [
  'breakPursuit',
  'keenScout',
  'berserkFury',
  'bloodLeech',
  'ironBulwark',
  'titanStrike',
  'artisanSoul',
  'swiftWind',
] as const

export type EmblemId = (typeof EMBLEM_IDS)[number]

export type EmblemDef = {
  id: EmblemId
  label: string
  icon: string
  effect: string
  tone: string
}

export const EMBLEM_DEF: Readonly<Record<EmblemId, EmblemDef>> = {
  breakPursuit: {
    id: 'breakPursuit',
    label: '破盾追击',
    icon: '⚔️',
    effect: '击碎敌盾立即追加 85% 攻击追击',
    tone: '#e2463a',
  },
  keenScout: {
    id: 'keenScout',
    label: '先手探弱',
    icon: '👁️',
    effect: '进战首次攻击额外揭示 1 个弱点',
    tone: '#3a98e0',
  },
  berserkFury: {
    id: 'berserkFury',
    label: '残血狂怒',
    icon: '🔥',
    effect: '生命低于 45% 时攻速 +35%',
    tone: '#f0721a',
  },
  bloodLeech: {
    id: 'bloodLeech',
    label: '破防吸血',
    icon: '💖',
    effect: '命中破防目标时回复伤害 30% 生命',
    tone: '#d93a66',
  },
  ironBulwark: {
    id: 'ironBulwark',
    label: '磐石壁垒',
    icon: '🛡️',
    effect: '受到敌人攻击时减伤 20%',
    tone: '#4a7ec4',
  },
  titanStrike: {
    id: 'titanStrike',
    label: '雷霆重击',
    icon: '🥊',
    effect: '普通与弱点攻击伤害 +22%',
    tone: '#c9881a',
  },
  artisanSoul: {
    id: 'artisanSoul',
    label: '工匠之魂',
    icon: '🔧',
    effect: '工坊作业有 15% 概率额外多产 1 份',
    tone: '#3f9a3a',
  },
  swiftWind: {
    id: 'swiftWind',
    label: '疾风步',
    icon: '🏃',
    effect: '战斗攻速恒定 +18%',
    tone: '#2ba69e',
  },
}

export const EMBLEM_FORGE_GOLD = 120
export const EMBLEM_FORGE_DUST = 1
export const EMBLEM_FORGE_MATERIALS: readonly ItemId[] = ['ore', 'herb', 'meat', 'slag']

export function isEmblemId(raw: unknown): raw is EmblemId {
  return typeof raw === 'string' && (EMBLEM_IDS as readonly string[]).includes(raw)
}

/** 紫档(5)开 1 槽，金档(9)开 2 槽，以下 0 槽。 */
export function workerEmblemSlots(worker: Pick<Worker, 'qualityTier'>): number {
  if (worker.qualityTier >= 9) return 2
  if (worker.qualityTier >= 5) return 1
  return 0
}

export function workerEmblemsOf(worker: Worker | null | undefined): EmblemId[] {
  if (!worker || !Array.isArray(worker.emblems)) return []
  return worker.emblems.filter(isEmblemId)
}

export function workerHasEmblem(worker: Worker | null | undefined, id: EmblemId): boolean {
  return workerEmblemsOf(worker).includes(id)
}

export function hydrateEmblems(save: Save): void {
  if (!save.emblemInventory || typeof save.emblemInventory !== 'object') {
    save.emblemInventory = {}
  }
  if (typeof save.emblemDust !== 'number' || !Number.isFinite(save.emblemDust) || save.emblemDust < 0) {
    save.emblemDust = 0
  }
  if (typeof save.bloodlineLocks !== 'number' || !Number.isFinite(save.bloodlineLocks) || save.bloodlineLocks < 0) {
    save.bloodlineLocks = 0
  }
  for (const w of save.workers ?? []) {
    if (!Array.isArray(w.emblems)) continue
    const cap = workerEmblemSlots(w)
    w.emblems = w.emblems.filter(isEmblemId).slice(0, cap)
  }
}

export function emblemStock(save: Save, id: EmblemId): number {
  return Math.max(0, Math.floor(save.emblemInventory?.[id] ?? 0))
}

export function addEmblem(save: Save, id: EmblemId, qty = 1): void {
  hydrateEmblems(save)
  save.emblemInventory![id] = emblemStock(save, id) + Math.max(0, Math.floor(qty))
}

/** 锻造 1 枚随机部落徽记（优先消耗 1 枚徽记重铸粉，否则扣 120 金 + 2 份基础素材）。优先倾向尚未持有的种类。 */
export function forgeEmblem(save: Save): ActionResult & { emblemId?: EmblemId } {
  hydrateEmblems(save)
  if ((save.emblemDust ?? 0) >= EMBLEM_FORGE_DUST) {
    save.emblemDust = (save.emblemDust ?? 0) - EMBLEM_FORGE_DUST
  } else {
    if (save.gold < EMBLEM_FORGE_GOLD) {
      return { ok: false, reason: `需要 ${EMBLEM_FORGE_DUST} 重铸粉，或 ${EMBLEM_FORGE_GOLD} 金币 + 2 基础素材` }
    }
    const mat = EMBLEM_FORGE_MATERIALS.find((id) => bankQty(save, id) >= 2)
    if (!mat) {
      return { ok: false, reason: `需要 ${EMBLEM_FORGE_DUST} 重铸粉，或任意基础素材（矿/草/肉/皮）×2` }
    }
    save.gold -= EMBLEM_FORGE_GOLD
    takeFromBank(save, mat, 2)
  }

  const unowned = EMBLEM_IDS.filter(
    (id) => emblemStock(save, id) === 0 && !save.workers.some((w) => workerHasEmblem(w, id)),
  )
  const pool = unowned.length > 0 ? unowned : EMBLEM_IDS
  const pick = pool[Math.floor(roll01(save) * pool.length) % pool.length]
  addEmblem(save, pick, 1)
  return {
    ok: true,
    emblemId: pick,
    message: `锻成部落徽记「${EMBLEM_DEF[pick].label}」！`,
  }
}

export function equipWorkerEmblem(save: Save, workerId: string, emblemId: EmblemId): ActionResult {
  hydrateEmblems(save)
  const worker = save.workers.find((w) => w.id === workerId)
  if (!worker) return { ok: false, reason: '找不到该苦工' }
  const cap = workerEmblemSlots(worker)
  if (cap <= 0) return { ok: false, reason: '苦工达到紫档后解锁徽记槽' }
  const cur = workerEmblemsOf(worker)
  if (cur.includes(emblemId)) return { ok: false, reason: '已佩戴同名徽记' }
  if (cur.length >= cap) return { ok: false, reason: `徽记槽已满（${cap}/${cap}），请先卸下一枚` }
  if (emblemStock(save, emblemId) < 1) return { ok: false, reason: '背包中没有该徽记' }

  save.emblemInventory![emblemId] = emblemStock(save, emblemId) - 1
  worker.emblems = [...cur, emblemId]
  return { ok: true, message: `已佩戴「${EMBLEM_DEF[emblemId].label}」` }
}

export function unequipWorkerEmblem(save: Save, workerId: string, emblemId: EmblemId): ActionResult {
  hydrateEmblems(save)
  const worker = save.workers.find((w) => w.id === workerId)
  if (!worker) return { ok: false, reason: '找不到该苦工' }
  const cur = workerEmblemsOf(worker)
  if (!cur.includes(emblemId)) return { ok: false, reason: '未佩戴该徽记' }

  worker.emblems = cur.filter((id) => id !== emblemId)
  addEmblem(save, emblemId, 1)
  return { ok: true, message: `已卸下「${EMBLEM_DEF[emblemId].label}」` }
}

/** 战斗攻速乘区（疾风步 + 残血狂怒）。 */
export function emblemSpeedMul(worker: Worker | null | undefined, hp: number, hpMax: number): number {
  let mul = 1
  if (workerHasEmblem(worker, 'swiftWind')) mul *= 1.18
  if (workerHasEmblem(worker, 'berserkFury') && hpMax > 0 && hp / hpMax < 0.45) mul *= 1.35
  return mul
}

/** 战斗攻击乘区（雷霆重击）。 */
export function emblemAttackMul(worker: Worker | null | undefined): number {
  return workerHasEmblem(worker, 'titanStrike') ? 1.22 : 1
}

/** 战斗承伤乘区（磐石壁垒）。 */
export function emblemTakenMul(worker: Worker | null | undefined): number {
  return workerHasEmblem(worker, 'ironBulwark') ? 0.8 : 1
}

export const ARTISAN_SOUL_EXTRA_CHANCE = 0.15

/** 工坊周期额外 +1 产出概率（工匠之魂：在岗佩戴者每人 +15%，合并上限 100%）。 */
export function emblemWorkshopExtraChance(save: Save, stationId: Save['workers'][number]['assignment']): number {
  if (!stationId) return 0
  let total = 0
  for (const worker of save.workers) {
    if (worker.assignment === stationId && workerHasEmblem(worker, 'artisanSoul')) {
      total += ARTISAN_SOUL_EXTRA_CHANCE
    }
  }
  return Math.min(1, total)
}
