import { alchemyCostLabel, rollAlchemyPotionBatch } from './alchemy'
import { addToBank } from './bank'
import { isAssistWorker } from './combatAssist'
import { grantWorkerCombatXp } from './combat'
import { takeCosts } from './costs'
import { completeInscriptionCycle } from './inscription'
import { applyGatherOutputs, applyHuntingPauseTick, applyMiningRecovery, isGatherFrozen, isGatherStation } from './gather'
import { craftGoldForLots, emitGain, mergeLots, pushLot, type GainSink, type ItemLot } from './gains'
import { applyStationWearOnComplete, applyStationWearProgress, ensureStationWear, resetStationWearCycle } from './stationWear'
import { decayAlchemyFog, workshopHpWorkMul } from './workshopHp'
import { assignedCount, canConsume, currentSpeed, pickConsume } from './query'
import { grantStationXp, selectedCategoryDef } from './stationProgress'
import { isRuneItemId, ITEM_DEF, RUNE_DEF } from './tables'
import { consumeFoodCycleCut, consumeFoodExtraOutput } from './food'
import { consumeDoubleMist, consumeRushCycle, mistQty } from './potions'
import { cycleOutputBonus } from './tools'
import {
  MANUAL_QUEUE_MAX,
  applyManualQualityOutput,
  dispatchManualRound,
  finishManualRound,
} from './workshopDispatch'
import { isStationUnlocked, stationLockedTip } from './stationUnlock'
import type { ActionResult, Save, StationId } from './types'
import { ARTISAN_ARCHIVE_XP_EFFECT, techEffectValue } from './tech'
import { scaleArtisanStationXp, workerStationCycleXp } from './workerLevel'

/** 1/6、1/7 这类 cycle 累加会卡在 0.999…，差一丁点到 1。 */
const CYCLE_EPS = 1e-9

function consumeInputs(save: Save, stationId: StationId): boolean {
  const pick = pickConsume(save, stationId)
  if (!pick) return false
  return takeCosts(save, pick.rules).ok
}

function completeAlchemyCycle(save: Save, now: number, into?: ItemLot[]): boolean {
  const pick = pickConsume(save, 'alchemy')
  if (!pick) return false
  if (!takeCosts(save, pick.rules).ok) return false
  const station = save.stations.alchemy
  const def = selectedCategoryDef(save, 'alchemy')
  const rolled = rollAlchemyPotionBatch(save)
  const qty = mistQty(save, 'alchemy', rolled.qty + cycleOutputBonus(save, 'alchemy', now))
  if (!addToBank(save, rolled.itemId, qty).ok) return false
  consumeDoubleMist(save, 'alchemy')
  consumeFoodExtraOutput(save, 'alchemy')
  pushLot(into, rolled.itemId, qty)
  station.completed += 1
  grantStationXp(save, 'alchemy', def.xpPerCycle)
  station.craftNotice = `炼成${ITEM_DEF[rolled.itemId].label}×${qty}（耗${alchemyCostLabel(pick.rules)}）`
  return true
}

function emitOutputs(save: Save, stationId: StationId, now: number, into?: ItemLot[]): boolean {
  const def = selectedCategoryDef(save, stationId)
  const bonus = cycleOutputBonus(save, stationId, now)
  for (const io of def.outputs) {
    const qty = mistQty(save, stationId, io.qty + (io === def.outputs[0] ? bonus : 0))
    const added = addToBank(save, io.itemId, qty)
    if (!added.ok) return false
    pushLot(into, io.itemId, qty)
  }
  consumeDoubleMist(save, stationId)
  consumeFoodExtraOutput(save, stationId)
  return true
}

/** 完成一次吞吐：按当前品类扣原料、写入物资，并给站 XP。成功有产出时另给在岗工人微量 XP。回调带 stationId；无产出也可带站内 notice。 */
export function completeCycle(
  save: Save,
  stationId: StationId,
  now = Date.now(),
  onGain?: GainSink,
): boolean {
  if (!canConsume(save, stationId)) return false
  const lots: ItemLot[] = []
  if (stationId === 'inscription') {
    const ok = completeInscriptionCycle(save, now, lots)
    if (ok) {
      emitCycleGain(save, stationId, lots, onGain, now)
      consumeRushCycle(save, stationId)
      consumeFoodCycleCut(save, stationId)
    }
    return ok
  }
  if (stationId === 'alchemy') {
    const ok = completeAlchemyCycle(save, now, lots)
    if (ok) {
      emitCycleGain(save, stationId, lots, onGain, now)
      consumeRushCycle(save, stationId)
      consumeFoodCycleCut(save, stationId)
    }
    return ok
  }
  if (!consumeInputs(save, stationId)) return false
  const station = save.stations[stationId]
  if (isGatherStation(stationId)) {
    if (!applyGatherOutputs(save, stationId, now, lots)) return false
  } else if (!emitOutputs(save, stationId, now, lots)) {
    return false
  }
  station.completed += 1
  grantStationXp(save, stationId, selectedCategoryDef(save, stationId).xpPerCycle)
  emitCycleGain(save, stationId, lots, onGain, now)
  consumeRushCycle(save, stationId)
  consumeFoodCycleCut(save, stationId)
  return true
}

function cycleProducedGoods(stationId: StationId, lots: ItemLot[], notice: string | null | undefined): boolean {
  if (stationId === 'hunting' && (notice ?? '').includes('遇险')) return false
  return lots.length > 0
}

function grantCycleCraftGold(save: Save, lots: ItemLot[]): number {
  const gold = craftGoldForLots(lots)
  if (gold > 0) save.gold += gold
  return gold
}

/** 成功产出用的站 xpPerCycle。铭刻成功取本轮配方，不取软失败那份。 */
function successXpPerCycle(save: Save, stationId: StationId, lots: ItemLot[]): number {
  if (stationId === 'inscription') {
    const itemId = lots[0]?.itemId
    if (isRuneItemId(itemId)) return RUNE_DEF[itemId].xpPerCycle
  }
  return selectedCategoryDef(save, stationId).xpPerCycle
}

/** 只发给 assignment 就是该站、且不是助战的在岗工人。升级走战斗同一条路径。 */
function grantOnDutyWorkerXp(save: Save, stationId: StationId, xpPerCycle: number): void {
  const base = workerStationCycleXp(xpPerCycle)
  const extra = techEffectValue(save, ARTISAN_ARCHIVE_XP_EFFECT)
  const amount = extra > 0 ? scaleArtisanStationXp(base, 1 + extra) : base
  for (const worker of save.workers) {
    if (worker.assignment !== stationId || isAssistWorker(worker)) continue
    grantWorkerCombatXp(worker, amount, save)
  }
}

function emitCycleGain(
  save: Save,
  stationId: StationId,
  lots: ItemLot[],
  onGain: GainSink | undefined,
  now: number,
): void {
  applyManualQualityOutput(save, stationId, lots)
  const gold = grantCycleCraftGold(save, lots)
  const station = save.stations[stationId]
  const produced = cycleProducedGoods(stationId, lots, station.gatherNotice ?? station.craftNotice)
  if (produced) grantOnDutyWorkerXp(save, stationId, successXpPerCycle(save, stationId, lots))
  applyStationWearOnComplete(save, stationId, now, produced)
  const weak = save.workers.some((worker) => worker.assignment === stationId && workshopHpWorkMul(worker) < 1)
  emitGain(onGain, lots, stationId, station.gatherNotice ?? station.craftNotice ?? null, gold, weak)
}

export function stepStation(
  save: Save,
  stationId: StationId,
  now = Date.now(),
  onGain?: GainSink,
  holdPull = false,
): void {
  ensureStationWear(save, stationId)
  if (stationId === 'mining') applyMiningRecovery(save)
  if (stationId === 'hunting') applyHuntingPauseTick(save)
  const station = save.stations[stationId]
  const n = assignedCount(save, stationId)
  if (n <= 0) {
    station.progress = 0
    station.stallReason = null
    resetStationWearCycle(save, stationId)
    if (stationId === 'alchemy') decayAlchemyFog(save)
    return
  }
  if (!station.auto && station.manualRounds <= 0) {
    station.progress = 0
    station.stallReason = null
    resetStationWearCycle(save, stationId)
    return
  }
  if (isGatherFrozen(save, stationId)) {
    station.stallReason = null
    if (stationId === 'alchemy') decayAlchemyFog(save)
    return
  }
  if (!canConsume(save, stationId)) {
    station.stallReason = 'emptyInput'
    if (stationId === 'alchemy') decayAlchemyFog(save)
    return
  }

  station.stallReason = null
  const speed = currentSpeed(save, stationId, now)
  station.progress += speed

  if (station.progress + CYCLE_EPS < 1) {
    applyStationWearProgress(save, stationId, speed, now)
    return
  }
  if (!canConsume(save, stationId)) {
    station.stallReason = 'emptyInput'
    return
  }
  if (!completeCycle(save, stationId, now, onGain)) return
  finishManualRound(save, stationId, holdPull)
}

export const DRUM_BOOST_SECONDS = 1.2

/** 酋长敲鼓催工：站上有人正在干活且原料齐全时，点击一次推进约 1.2 秒制造进度（满格当场出货）。 */
export function drumBoostStation(
  save: Save,
  stationId: StationId,
  now = Date.now(),
  onGain?: GainSink,
): ActionResult {
  if (!isStationUnlocked(save, stationId)) return { ok: false, reason: stationLockedTip(stationId) }
  if (assignedCount(save, stationId) <= 0) return { ok: false, reason: '站上没有苦工在岗' }
  if (isGatherFrozen(save, stationId)) return { ok: false, reason: '资源点恢复中' }
  if (!canConsume(save, stationId)) return { ok: false, reason: '原料不足' }
  const station = save.stations[stationId]
  const speed = currentSpeed(save, stationId, now)
  const delta = Math.max(0.06, speed * DRUM_BOOST_SECONDS)
  station.stallReason = null
  station.progress += delta
  if (station.progress + CYCLE_EPS < 1) {
    applyStationWearProgress(save, stationId, delta, now)
    return { ok: true }
  }
  if (!completeCycle(save, stationId, now, onGain)) return { ok: false, reason: '原料不足' }
  finishManualRound(save, stationId)
  return { ok: true }
}

/**
 * 工坊站卡点击统一入口：
 * - 空站：拉营地首位满血苦工上岗；
 * - 有人在岗的手动站（排队未满 5 轮且营地有人）：追加 1 轮排队并附赠敲鼓催工推进进度；
 * - 有人在岗的自动站、排队已满 5 轮或营地暂无后备人手：直接执行敲鼓催工推进进度，不弹报错！
 */
export function tapWorkshopStation(
  save: Save,
  stationId: StationId,
  now = Date.now(),
  onGain?: GainSink,
): ActionResult {
  if (!isStationUnlocked(save, stationId)) return { ok: false, reason: stationLockedTip(stationId) }
  const station = save.stations[stationId]
  const busy = assignedCount(save, stationId) > 0
  if (!busy) {
    return dispatchManualRound(save, stationId)
  }
  if (!station.auto && station.manualRounds < MANUAL_QUEUE_MAX) {
    const queued = dispatchManualRound(save, stationId)
    drumBoostStation(save, stationId, now, onGain)
    if (queued.ok) return queued
    return { ok: true }
  }
  return drumBoostStation(save, stationId, now, onGain)
}
