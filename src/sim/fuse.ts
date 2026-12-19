import { addEmblem, workerEmblemsOf } from './emblems'
import { restingWorkers } from './assign'
import { isWorkerInBeastPvp } from './beastPvpQuery'
import { isWorkerInHerbPvp } from './herbPvpQuery'
import { isWorkerMobilizing } from './mobilizeQuery'
import { fillWorkerHp } from './combat'
import { starterGuideFuseAttr } from './encounters'
import { sendWorkerToRestTail, unloadFood } from './food'
import { mainlineStepOf } from './mainlineQuest'
import { FUSE_ZEAL_DURATION_S } from './potions'
import { clearWorkerNew, findWorker, spawnWorkerWith } from './recruit'
import { workerFromTotalXp, workerTotalXp } from './workerLevel'
import { roll01 } from './rng'
import { QUALITY_MAX, workerQualityDef } from './tables'
import {
  isWorkerRaceId,
  isWorkerRaceUnlocked,
  rollWorkerName,
  unlockedWorkerRacePool,
  workerRaceLabel,
} from './workerRace'
import { applyFuseRaceUnlocks } from './workerRaceUnlock'
import type { ActionResult, QualityTier, Save, Worker, WorkerRaceId } from './types'

/**
 * 同阶合成大成功：保底先升一阶，再按原料档掷一次，中了结果再高一阶。
 * 品质 1～10 为白、绿、蓝、青、紫、橙、粉、红、金、彩。十档对不齐四段，按下表：
 * - 最低两档 白、绿（1、2）→ 12%
 * - 中间 蓝、青、紫、橙（3～6）→ 8%
 * - 接近满品 粉、红（7、8）→ 3%（再跳落到金或彩）
 * - 金（9）保底已是彩，无法再高 → 不掷
 * - 彩（10）满品，合成本身会被拒绝
 */
export const FUSE_JACKPOT_RATE_LOW = 0.12
export const FUSE_JACKPOT_RATE_MID = 0.08
export const FUSE_JACKPOT_RATE_HIGH = 0.03
export const MIN_BATCH_WORKFORCE = 6
export const FUSE_INHERIT_RATE = 0.8

export const FUSE_JACKPOT_RATE_BY_TIER: Record<QualityTier, number | null> = {
  1: FUSE_JACKPOT_RATE_LOW,
  2: FUSE_JACKPOT_RATE_LOW,
  3: FUSE_JACKPOT_RATE_MID,
  4: FUSE_JACKPOT_RATE_MID,
  5: FUSE_JACKPOT_RATE_MID,
  6: FUSE_JACKPOT_RATE_MID,
  7: FUSE_JACKPOT_RATE_HIGH,
  8: FUSE_JACKPOT_RATE_HIGH,
  9: null,
  10: null,
}

/** 原料档的大成功概率。保底升一阶后已到顶则 null，调用方不再掷。 */
export function fuseJackpotRate(sourceTier: QualityTier): number | null {
  if (sourceTier + 1 >= QUALITY_MAX) return null
  return FUSE_JACKPOT_RATE_BY_TIER[sourceTier]
}

function rolledFuseTier(save: Save, sourceTier: QualityTier): { tier: QualityTier; jackpot: boolean } {
  const next = (sourceTier + 1) as QualityTier
  const rate = fuseJackpotRate(sourceTier)
  if (rate == null || roll01(save) >= rate) return { tier: next, jackpot: false }
  return { tier: (next + 1) as QualityTier, jackpot: true }
}

/** 站上、在岗拖到营地、拖到工位，一律用这句拒绝。 */
export const CAMP_FUSE_ONLY_REASON = '只能在营地合成'
/** 主线还没教到合成时，拖合/合成直接失败。 */
export const FUSE_NOT_TAUGHT_REASON = '还没教你合成'

/** 当前步已经到合成，或跳过了合成，才允许合。 */
export function isFuseTaught(save: Pick<Save, 'guideQuestStep' | 'guideQuestSkipped'>): boolean {
  const fuseAt = mainlineStepOf('fuse')
  if (fuseAt <= 0) return true
  const step =
    typeof save.guideQuestStep === 'number' && Number.isFinite(save.guideQuestStep)
      ? Math.floor(save.guideQuestStep)
      : 1
  if (step >= fuseAt) return true
  return (save.guideQuestSkipped ?? []).includes('fuse')
}

/** 仅在新手喂药引导步（potionUse）完成或跳过前保留合成 1 血；日常合成直接满血登场。 */
export function isTutorialFuseWeakPhase(save: Pick<Save, 'guideQuestStep' | 'guideQuestSkipped'>): boolean {
  const potionUseAt = mainlineStepOf('potionUse')
  if (potionUseAt <= 0) return false
  if ((save.guideQuestSkipped ?? []).includes('potionUse')) return false
  const step =
    typeof save.guideQuestStep === 'number' && Number.isFinite(save.guideQuestStep)
      ? Math.floor(save.guideQuestStep)
      : 1
  return step <= potionUseAt
}

/** 单次掷骰：中间 80%（[0.1, 0.9)）继承父母已解锁种族（各 40%），两端 20%（[0, 0.1) ∪ [0.9, 1)）在已解锁图鉴池均匀变异。 */
export function rollFuseWorkerRace(
  save: Save,
  raceA?: WorkerRaceId | null,
  raceB?: WorkerRaceId | null,
): WorkerRaceId {
  const pool = unlockedWorkerRacePool(save)
  const r = Math.min(0.999999, Math.max(0, roll01(save)))
  const edge = (1 - FUSE_INHERIT_RATE) / 2 // 0.1
  const validA = isWorkerRaceId(raceA) && isWorkerRaceUnlocked(save, raceA) ? raceA : null
  const validB = isWorkerRaceId(raceB) && isWorkerRaceUnlocked(save, raceB) ? raceB : null
  if (r >= edge && r < 1 - edge && (validA || validB)) {
    if (validA && validB) return r < 0.5 ? validA : validB
    return (validA ?? validB)!
  }
  const mutT =
    r < edge
      ? (r / edge) * 0.5
      : r >= 1 - edge
        ? 0.5 + ((r - (1 - edge)) / edge) * 0.5
        : r
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(mutT * pool.length)))
  return pool[index] ?? pool[0] ?? 'orc'
}

function stripSlots(save: Save, worker: Worker): void {
  if (worker.foodSlot) unloadFood(save, worker.id)
  for (const emb of workerEmblemsOf(worker)) addEmblem(save, emb, 1)
  worker.emblems = []
}

function fusePairAt(save: Save, a: Worker, b: Worker): ActionResult {
  clearWorkerNew(save, a.id)
  clearWorkerNew(save, b.id)
  stripSlots(save, a)
  stripSlots(save, b)
  const rolled = rolledFuseTier(save, a.qualityTier)
  const nextTier = rolled.tier
  let race: WorkerRaceId
  if (save.fuseLockBloodline && (save.bloodlineLocks ?? 0) >= 1 && a.race && isWorkerRaceId(a.race) && isWorkerRaceUnlocked(save, a.race)) {
    save.bloodlineLocks = (save.bloodlineLocks ?? 0) - 1
    race = a.race
  } else {
    race = rollFuseWorkerRace(save, a.race, b.race)
  }
  const givenName = rollWorkerName(save, race)
  const pinned = starterGuideFuseAttr(save)
  const keptAttrs = pinned ? [pinned] : a.combatAttrs
  const sumTotal = workerTotalXp(a.level, a.xp) + workerTotalXp(b.level, b.xp)
  const progress = workerFromTotalXp(sumTotal)
  save.workers = save.workers.filter((w) => w.id !== a.id && w.id !== b.id)
  const worker = spawnWorkerWith(save, nextTier, undefined, keptAttrs)
  worker.race = race
  worker.name = givenName
  applyFuseRaceUnlocks(save, race, nextTier)
  worker.level = progress.level
  worker.xp = progress.xp
  fillWorkerHp(worker, undefined, save)
  worker.fatigueDebt = 0
  if (isTutorialFuseWeakPhase(save)) {
    worker.hp = 1
  } else {
    worker.hp = worker.hpMax
    worker.potion = {
      ...worker.potion,
      zealUntil: save.elapsedS + FUSE_ZEAL_DURATION_S,
    }
  }
  worker.assignment = null
  sendWorkerToRestTail(save, worker.id)
  const quality = workerQualityDef(nextTier)
  const raceName = workerRaceLabel(worker.race) || '苦工'
  save.fuseDragTipDone = true
  return {
    ok: true,
    message: `合成出${worker.name ?? worker.id}（${quality.label}·${raceName}）`,
    ...(rolled.jackpot ? { fuseJackpot: true } : {}),
  }
}

export function hydrateFuseDragTip(save: Save): void {
  save.fuseDragTipDone = save.fuseDragTipDone === true
}

function fusePairReady(a: Worker | undefined, b: Worker | undefined): ActionResult | null {
  if (!a || !b) return { ok: false, reason: '没有这个苦工' }
  if (a.id === b.id) return { ok: false, reason: '不能合成同一个人' }
  if (a.qualityTier !== b.qualityTier) return { ok: false, reason: '品质不同，不能合成' }
  if (a.qualityTier >= QUALITY_MAX) return { ok: false, reason: '已是最高品质' }
  return null
}

function campOnly(a: Worker, b: Worker): ActionResult | null {
  if (a.assignment != null || b.assignment != null) return { ok: false, reason: CAMP_FUSE_ONLY_REASON }
  return null
}

function fieldBlock(save: Save, a: Worker, b: Worker): ActionResult | null {
  if (isWorkerMobilizing(save, a.id) || isWorkerMobilizing(save, b.id)) return { ok: false, reason: '待出战中' }
  if (isWorkerInHerbPvp(save, a.id) || isWorkerInHerbPvp(save, b.id)) return { ok: false, reason: '正在割草' }
  if (isWorkerInBeastPvp(save, a.id) || isWorkerInBeastPvp(save, b.id)) return { ok: false, reason: '正在困兽' }
  return null
}

/** 两人都在营地、同档、未满档。消耗两人，产出 1 个至少高一档的新人，排到营地队尾。主线还没教合成时不能合。 */
export function fuseWorkers(save: Save, workerIdA: string, workerIdB: string): ActionResult {
  if (!isFuseTaught(save)) return { ok: false, reason: FUSE_NOT_TAUGHT_REASON }
  if (!workerIdA || !workerIdB) return { ok: false, reason: '请选两个同品质苦工' }
  if (workerIdA === workerIdB) return { ok: false, reason: '不能合成同一个人' }
  const a = findWorker(save, workerIdA)
  const b = findWorker(save, workerIdB)
  const ready = fusePairReady(a, b)
  if (ready || !a || !b) return ready ?? { ok: false, reason: '没有这个苦工' }
  const camp = campOnly(a, b)
  if (camp) return camp
  const field = fieldBlock(save, a, b)
  if (field) return field
  return fusePairAt(save, a, b)
}

/** 两人都在营地、同档、未满档，且不在割草或困兽。主线还没教合成时不能合。 */
export function canFuseRestWorkers(save: Save, workerIdA: string, workerIdB: string): boolean {
  if (!isFuseTaught(save)) return false
  if (!workerIdA || !workerIdB || workerIdA === workerIdB) return false
  const a = findWorker(save, workerIdA)
  const b = findWorker(save, workerIdB)
  if (!a || !b) return false
  if (campOnly(a, b) || fieldBlock(save, a, b)) return false
  return fusePairReady(a, b) == null
}

/** 营地同档合成。有人在岗则拒绝。 */
export function fuseRestWorkers(save: Save, workerIdA: string, workerIdB: string): ActionResult {
  return fuseWorkers(save, workerIdA, workerIdB)
}

function eligibleBatchCampWorkers(save: Save): Worker[] {
  return restingWorkers(save).filter(
    (w) =>
      w.guest !== true &&
      !w.id.startsWith('assist-') &&
      !isWorkerMobilizing(save, w.id) &&
      w.qualityTier < QUALITY_MAX,
  )
}

function totalRosterCount(save: Save): number {
  return save.workers.filter((w) => w.guest !== true && !w.id.startsWith('assist-')).length
}

/** 当前一键合成在不跌破最低劳动力（默认 6 人）前提下，首轮至少可合的对数。 */
export function batchFusePairCount(save: Save, minWorkforce = MIN_BATCH_WORKFORCE): number {
  if (!isFuseTaught(save)) return 0
  const quota = Math.max(0, totalRosterCount(save) - Math.max(1, Math.floor(minWorkforce)))
  if (quota <= 0) return 0
  const counts = new Map<QualityTier, number>()
  for (const w of eligibleBatchCampWorkers(save)) {
    counts.set(w.qualityTier, (counts.get(w.qualityTier) ?? 0) + 1)
  }
  let pairs = 0
  for (const n of counts.values()) pairs += Math.floor(n / 2)
  return Math.min(quota, pairs)
}

/** 营地一键批量合成：从低品质起自动成对合成，保留至少 minWorkforce（默认 6）名总劳动力防产线断档。 */
export function batchFuseRestWorkers(save: Save, minWorkforce = MIN_BATCH_WORKFORCE): ActionResult {
  if (!isFuseTaught(save)) return { ok: false, reason: FUSE_NOT_TAUGHT_REASON }
  const floor = Math.max(1, Math.floor(minWorkforce))
  if (totalRosterCount(save) <= floor) {
    return { ok: false, reason: `总苦工不超过 ${floor} 人时请手动拖拽合成，以免工坊缺人` }
  }
  let mergedCount = 0
  let highestTier: QualityTier = 1
  let bestWorker: Worker | null = null
  let anyJackpot = false

  while (totalRosterCount(save) > floor) {
    const camp = eligibleBatchCampWorkers(save)
    const byTier = new Map<QualityTier, Worker[]>()
    for (const w of camp) {
      const list = byTier.get(w.qualityTier) ?? []
      list.push(w)
      byTier.set(w.qualityTier, list)
    }
    let pickedPair: [Worker, Worker] | null = null
    for (let t = 1 as QualityTier; t < QUALITY_MAX; t = (t + 1) as QualityTier) {
      const group = byTier.get(t)
      if (group && group.length >= 2) {
        pickedPair = [group[0]!, group[1]!]
        break
      }
    }
    if (!pickedPair) break
    const beforeIds = new Set(save.workers.map((w) => w.id))
    const res = fuseWorkers(save, pickedPair[0].id, pickedPair[1].id)
    if (!res.ok) break
    mergedCount += 1
    if (res.fuseJackpot) anyJackpot = true
    const created = save.workers.find((w) => !beforeIds.has(w.id)) ?? null
    if (created && created.qualityTier >= highestTier) {
      highestTier = created.qualityTier
      bestWorker = created
    }
  }

  if (mergedCount <= 0) return { ok: false, reason: '营地没有可配对的同品质空闲苦工' }
  const quality = workerQualityDef(highestTier)
  const raceName = bestWorker ? workerRaceLabel(bestWorker.race) || '苦工' : '苦工'
  return {
    ok: true,
    message: `一键合成 ${mergedCount} 次，最高升至${quality.label}·${raceName}`,
    ...(anyJackpot ? { fuseJackpot: true } : {}),
  }
}
