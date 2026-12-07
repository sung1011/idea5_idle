import { addToBank, bankQty, takeFromBank } from './bank'
import { bindRecallRestFood } from './moduleUnlock'
import { isWorkerInCombat } from './combat'
import { clearWorkerNew, findWorker } from './recruit'
import {
  FOOD_HEAL_RATIO,
  foodBuffDef,
  HUNTER_SKEWER_GUARD_S,
  isFoodItemId,
  ITEM_DEF,
  MEAL_CYCLE_CUT,
  ROAST_EXTRA_OUTPUT,
  STEW_RESIST_S,
  type FoodItemId,
} from './tables'
import { isWorkerInBeastPvp } from './beastPvpQuery'
import { isWorkerInHerbPvp } from './herbPvpQuery'
import { isWorkerInTreasureMine } from './treasureMineQuery'
import { applyCampMealMul, RACE_TALENT_REDUCTION_CAP } from './raceTalent'
import { isWoundedHp } from './workshopHp'
import type {
  ActionResult,
  EffectId,
  FoodSlot,
  ItemId,
  ProductionBuff,
  Save,
  StationId,
  Worker,
} from './types'

export function foodEffectsOf(buff: ProductionBuff): FoodSlot['effects'] {
  return [{ effectId: buff.effectId, value: buff.mul, source: 'food' }]
}

export function makeFoodSlot(itemId: FoodItemId, leftover: number, now: number): FoodSlot {
  const buff = { ...FOOD_BUFF_OR_THROW(itemId) }
  return {
    itemId,
    qty: Math.max(0, Math.floor(leftover)),
    buff,
    expiresAt: now + buff.durationS * 1000,
    effects: foodEffectsOf(buff),
  }
}

function FOOD_BUFF_OR_THROW(itemId: FoodItemId): ProductionBuff {
  const buff = foodBuffDef(itemId)
  if (!buff) throw new Error(`missing food buff: ${itemId}`)
  return buff
}

export function isFoodBuffActive(slot: FoodSlot | null | undefined, now: number): boolean {
  return !!slot && now < slot.expiresAt
}

export function foodBuffRemainS(slot: FoodSlot | null | undefined, now: number): number {
  if (!slot) return 0
  return Math.max(0, Math.ceil((slot.expiresAt - now) / 1000))
}

export function foodEffectValue(slot: FoodSlot | null | undefined, effectId: EffectId, now: number): number {
  if (!isFoodBuffActive(slot, now) || !slot) return 0
  let best = 0
  if (slot.buff.effectId === effectId && slot.buff.mul > best) best = slot.buff.mul
  for (const effect of slot.effects) {
    if (effect.effectId === effectId && effect.value > best) best = effect.value
  }
  return best
}

function returnLeftover(save: Save, slot: FoodSlot | null): void {
  if (!slot || slot.qty <= 0) return
  addToBank(save, slot.itemId, slot.qty)
}

function applyFreshBuff(slot: FoodSlot, now: number): void {
  const fresh = foodBuffDef(slot.itemId)
  if (fresh) slot.buff = { ...fresh }
  slot.expiresAt = now + slot.buff.durationS * 1000
  slot.effects = foodEffectsOf(slot.buff)
}

/** 个人食物槽已废弃，不再按到期续吃。 */
export function refreshWorkerFood(_worker: Worker, _now: number): void {}

/** 旧档个人槽余粮退回物资，然后清空。 */
export function migrateWorkerFoodSlots(save: Save): void {
  for (const worker of save.workers) {
    const slot = worker.foodSlot
    if (slot && slot.qty > 0) addToBank(save, slot.itemId, Math.floor(slot.qty))
    worker.foodSlot = null
  }
}

export function hydrateRestFoodId(raw: unknown): FoodItemId | null {
  return isFoodItemId(raw) ? raw : null
}

export function selectRestFood(save: Save, itemId: FoodItemId | null): ActionResult {
  if (itemId !== null && !isFoodItemId(itemId)) return { ok: false, reason: '不是烹饪食物' }
  if (itemId !== null && bankQty(save, itemId) <= 0) return { ok: false, reason: '没有这份伙食' }
  save.restFoodId = itemId
  return { ok: true }
}

function applyRestFoodBuff(worker: Worker, itemId: FoodItemId, now: number, elapsedS = 0): void {
  const def = foodBuffDef(itemId)
  if (!def) {
    worker.foodBuff = null
    worker.foodCycleCut = false
    worker.foodExtraOutput = false
    worker.workshopResistUntil = null
    worker.dutyGuardUntil = null
    return
  }
  const mealMul = applyCampMealMul(1, worker)
  const durationS = def.durationS * mealMul
  worker.foodBuff = { itemId, expiresAt: now + durationS * 1000 }
  worker.foodCycleCut = itemId === 'meal'
  worker.foodExtraOutput = itemId === 'roast'
  worker.workshopResistUntil = itemId === 'stew' ? elapsedS + STEW_RESIST_S * mealMul : null
  worker.dutyGuardUntil = itemId === 'hunterSkewer' ? elapsedS + HUNTER_SKEWER_GUARD_S * mealMul : null
}

function foodStationWorker(save: Save, stationId: StationId): Worker | null {
  return save.workers.find((worker) => worker.assignment === stationId) ?? null
}

/** 熟食：下一次派工耗时缩短 10%。 */
export function foodCycleCutMul(worker: Worker): number {
  if (!worker.foodCycleCut) return 1
  const cut = Math.min(RACE_TALENT_REDUCTION_CAP, MEAL_CYCLE_CUT * applyCampMealMul(1, worker))
  return 1 / (1 - cut)
}

/** 烤肉：下一次成功产出多带 1 件。 */
export function foodExtraOutputBonus(save: Save, stationId: StationId): number {
  const worker = foodStationWorker(save, stationId)
  return worker?.foodExtraOutput ? ROAST_EXTRA_OUTPUT : 0
}

/** 这名在岗苦工走完一轮后清掉熟食加速。 */
export function consumeFoodCycleCut(save: Save, stationId: StationId): void {
  const worker = foodStationWorker(save, stationId)
  if (worker?.foodCycleCut) worker.foodCycleCut = false
}

/** 这名在岗苦工成功产出后清掉烤肉加件。 */
export function consumeFoodExtraOutput(save: Save, stationId: StationId): void {
  const worker = foodStationWorker(save, stationId)
  if (worker?.foodExtraOutput) worker.foodExtraOutput = false
}

/** 进食挂上的短时效果。过期视为没有。 */
export function foodBuffEffectValue(worker: Worker, effectId: EffectId, now: number): number {
  const buff = worker.foodBuff
  if (!buff || !(now < buff.expiresAt)) return 0
  const def = foodBuffDef(buff.itemId)
  if (!def || def.effectId !== effectId || !(def.mul > 0)) return 0
  const bonus = applyCampMealMul(1, worker) - 1
  if (!(bonus > 0) || def.mul <= 1) return def.mul
  return 1 + (def.mul - 1) * (1 + bonus)
}

/**
 * 已在休息（无岗、不在战斗/夺宝）时把该工人挪到名册末尾。
 * 仍在岗或行军中不动，避免伤员撤岗后堵在休息队首。
 */
export function sendWorkerToRestTail(save: Save, workerId: string): boolean {
  const index = save.workers.findIndex((worker) => worker.id === workerId)
  if (index < 0) return false
  const worker = save.workers[index]
  if (!worker || worker.assignment !== null) return false
  if (
    isWorkerInCombat(save, workerId) ||
    isWorkerInTreasureMine(save, workerId) ||
    isWorkerInHerbPvp(save, workerId) ||
    isWorkerInBeastPvp(save, workerId)
  ) {
    return false
  }
  if (index === save.workers.length - 1) return true
  const [moved] = save.workers.splice(index, 1)
  if (moved) save.workers.push(moved)
  return true
}

export type RestEatNotice = { workerId: string; message: string }

const restEatNotices: RestEatNotice[] = []

/** 取出并清空本拍进食标记。离线追赶调用后丢掉，不播动画。 */
export function takeRestEatNotices(): RestEatNotice[] {
  if (restEatNotices.length === 0) return []
  return restEatNotices.splice(0, restEatNotices.length)
}

function restEatMessage(label: string, healed: number): string {
  return healed > 0 ? `吃了${label} +${healed}` : `吃了${label}`
}

/**
 * 刚进入休息：先排到名册队尾。残血且选了伙食时再从物资扣 1 份并回血。
 * 未选、没货、不在休息、或仍在战斗/夺宝时不吃。吃到才记一条供界面播。
 */
export function offerRestFood(save: Save, workerId: string, now = save.lastTick || Date.now()): ActionResult | null {
  if (!sendWorkerToRestTail(save, workerId)) return null
  const worker = findWorker(save, workerId)
  if (!worker || !isWoundedHp(worker)) return null
  const itemId = save.restFoodId
  if (!itemId || !isFoodItemId(itemId)) return null
  if (bankQty(save, itemId) < 1) return null
  const took = takeFromBank(save, itemId, 1)
  if (!took.ok) return null
  const healed = applyFoodHeal(worker, itemId)
  applyRestFoodBuff(worker, itemId, now, save.elapsedS)
  const message = restEatMessage(ITEM_DEF[itemId].label, healed)
  restEatNotices.push({ workerId, message })
  return { ok: true, message }
}

/** 待出战苦工在营地未满血（含劳损）时，若营地备有伙食则主动吃 1 份补足出征体力。 */
export function offerMobilizeFood(save: Save, workerId: string, now = save.lastTick || Date.now()): boolean {
  const worker = findWorker(save, workerId)
  if (!worker || worker.assignment !== null) return false
  const debt = Number.isFinite(worker.fatigueDebt) ? Math.max(0, worker.fatigueDebt) : 0
  if (worker.hp >= worker.hpMax && debt <= 0) return false
  const itemId = save.restFoodId
  if (!itemId || !isFoodItemId(itemId) || bankQty(save, itemId) < 1) return false
  const took = takeFromBank(save, itemId, 1)
  if (!took.ok) return false
  const totalAmount = Math.max(
    1,
    Math.round(foodHealAmount(itemId, worker.hpMax, worker.hp) * applyCampMealMul(1, worker)),
  )
  const debtCut = Math.min(debt, totalAmount)
  worker.fatigueDebt = debt - debtCut
  const hpGain = Math.max(0, totalAmount - debtCut)
  const nextHp = Math.min(worker.hpMax, Math.ceil(worker.hp + hpGain))
  const healed = Math.max(debtCut > 0 ? 1 : 0, nextHp - worker.hp)
  worker.hp = nextHp
  if (worker.hp >= worker.hpMax && worker.fatigueDebt <= 1e-6) {
    worker.hp = worker.hpMax
    worker.fatigueDebt = 0
  }
  applyRestFoodBuff(worker, itemId, now, save.elapsedS)
  restEatNotices.push({ workerId, message: restEatMessage(ITEM_DEF[itemId].label, healed) })
  return true
}

export function refreshFoodSlots(save: Save, now: number): void {
  for (const worker of save.workers) refreshWorkerFood(worker, now)
}

export function loadFood(save: Save, workerId: string, itemId: ItemId, qty: number, now = Date.now()): ActionResult {
  if (!isFoodItemId(itemId)) return { ok: false, reason: '不是烹饪食物' }
  const copies = Math.floor(qty)
  if (copies < 1) return { ok: false, reason: '数量无效' }
  const worker = findWorker(save, workerId)
  if (!worker) return { ok: false, reason: '没有这个苦工' }
  clearWorkerNew(save, workerId)
  if (bankQty(save, itemId) < copies) return { ok: false, reason: `${ITEM_DEF[itemId].label}见底` }

  refreshWorkerFood(worker, now)
  const current = worker.foodSlot
  if (current && current.itemId === itemId && isFoodBuffActive(current, now)) {
    const took = takeFromBank(save, itemId, copies)
    if (!took.ok) return took
    current.qty += copies
    return { ok: true, message: `槽内${ITEM_DEF[itemId].label} +${copies}` }
  }

  returnLeftover(save, current)
  const took = takeFromBank(save, itemId, copies)
  if (!took.ok) return took
  worker.foodSlot = makeFoodSlot(itemId, copies - 1, now)
  const label = ITEM_DEF[itemId].label
  if (current && current.itemId !== itemId) {
    return { ok: true, message: `换食为${label}` }
  }
  return { ok: true, message: `装入${label}` }
}

export function unloadFood(save: Save, workerId: string): ActionResult {
  const worker = findWorker(save, workerId)
  if (!worker) return { ok: false, reason: '没有这个苦工' }
  clearWorkerNew(save, workerId)
  if (!worker.foodSlot) return { ok: false, reason: '没有装食物' }
  returnLeftover(save, worker.foodSlot)
  worker.foodSlot = null
  return { ok: true, message: '已卸下食物' }
}

function safeHpMax(hpMax: number): number {
  return Math.max(1, Math.floor(hpMax))
}

/** 回血量：ceil(hpMax * 比例)，至少使 HP>1。 */
export function foodHealAmount(itemId: ItemId, hpMax: number, hp: number): number {
  const ratio = isFoodItemId(itemId) ? FOOD_HEAL_RATIO[itemId] : 0
  let amount = Math.max(1, Math.ceil(safeHpMax(hpMax) * ratio))
  if (hp + amount <= 1) amount = Math.max(1, 2 - hp)
  return amount
}

export function applyFoodHeal(worker: Worker, itemId: ItemId): number {
  const amount = Math.max(
    1,
    Math.round(foodHealAmount(itemId, worker.hpMax, worker.hp) * applyCampMealMul(1, worker)),
  )
  const next = Math.min(worker.hpMax, worker.hp + amount)
  const healed = next - worker.hp
  worker.hp = next
  return healed
}

function canEatSlot(slot: NonNullable<Worker['foodSlot']>): boolean {
  return slot.qty >= 1
}

/** 槽内再吃 1 份：扣 qty，按当前食物重计 Buff，并按食物回血。 */
export function eatFood(save: Save, workerId: string, now = Date.now()): ActionResult {
  const worker = findWorker(save, workerId)
  if (!worker) return { ok: false, reason: '没有这个苦工' }
  const slot = worker.foodSlot
  if (!slot) return { ok: false, reason: '没有装食物' }
  if (!canEatSlot(slot)) return { ok: false, reason: '没有余粮' }
  const itemId = slot.itemId
  slot.qty -= 1
  applyFreshBuff(slot, now)
  const healed = applyFoodHeal(worker, itemId)
  const label = ITEM_DEF[itemId].label
  return { ok: true, message: healed > 0 ? `吃了1份${label}，HP+${healed}` : `吃了1份${label}` }
}

/** 旧入口：在岗 / 战后不再吃个人槽。进食只在进入休息时。 */
export function tryAutoEatWhenWounded(save: Save, workerId: string, now = Date.now()): ActionResult | null {
  return offerRestFood(save, workerId, now)
}

export function tryAutoEatAssigned(_save: Save, _stationId: StationId, _now = Date.now()): void {}

export function tryAutoEatAfterCombat(save: Save, workerIds: readonly string[], now = Date.now()): void {
  for (const id of workerIds) offerRestFood(save, id, now)
}

/** 测试 / hydrate：按表重写当前 Buff 截止。 */
export function restartFoodBuff(slot: FoodSlot, now: number): void {
  applyFreshBuff(slot, now)
}

bindRecallRestFood(offerRestFood)
