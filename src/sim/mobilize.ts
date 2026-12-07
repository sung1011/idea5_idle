import { assignRestingToFirstEmpty } from './assign'
import { addToBank, bankQty, takeFromBank } from './bank'
import { BEAST_PARTY_MAX, BEAST_STAMINA_COST, startBeastFight } from './beastPvp'
import { isWorkerInBeastPvp } from './beastPvpQuery'
import { clonePlain } from './clone'
import {
  COMBAT_PARTY_MAX,
  canReinforceCombat,
  combatReturnBlockReason,
  combatStatus,
  fieldFighterCount,
  isCombatLost,
  isFighting,
  isFullCombatHp,
  isWorkerInCombat,
  type CombatLogSink,
} from './combat'
import { isAssistWorker } from './combatAssist'
import { collapseCosts, missingCostLabels, missingCosts, resolveNeedPayItem } from './costs'
import {
  claimDungeonChestBlockReason,
  reinforceDungeonCombat,
  startDungeonCombat,
} from './dungeon'
import { DUNGEON_ATTEMPTS_PER_DAY, DUNGEON_NEEDS, DUNGEON_PARTY_MAX } from './dungeonTables'
import {
  combatSupplyNeeds,
  reinforceCombat,
  reinforceLostCombat,
  startCombat,
} from './encounters'
import { offerMobilizeFood, offerRestFood, sendWorkerToRestTail } from './food'
import {
  HERB_PVP_PLAYER_CAP,
  herbWeedCost,
  herbWorkerCounters,
  startHerbWeed,
} from './herbPvp'
import { isWorkerInHerbPvp } from './herbPvpQuery'
import { isWorkerMobilizing, mobilizationsOf } from './mobilizeQuery'
import { clearWorkerNew } from './recruit'
import { confirmableRunePicks, runePickBlockReason, type RunePickMap } from './runes'
import { resetStationWearCycle } from './stationWear'
import { isRuneItemId, isStationId, STATION_DEF, type IoRule } from './tables'
import {
  TREASURE_RAID_CAP,
  TREASURE_REINFORCE_COST,
  addVault,
  claimTreasureMine,
  raidStakeCost,
  reinforceTreasureRaid,
  sandShortTip,
  startTreasureRaid,
  treasureCrewCap,
  treasureRaidOpenForReinforce,
  trySpendVault,
  vaultQty,
} from './treasureMine'
import { isWorkerInTreasureMine } from './treasureMineQuery'
import type {
  ActionResult,
  EncounterNeedMap,
  EnemyEncounter,
  ItemId,
  MobilizationOrder,
  MobilizeTarget,
  RuneItemId,
  Save,
  StationId,
  TreasureId,
  Worker,
} from './types'
import { pullWaitingManualRounds } from './workshopDispatch'
import { isFullWorkshopHp, workerWearHp } from './workshopHp'

export type WorkerMobilizeStatus =
  | { kind: 'ready'; label: string; pickable: true; tone: 'ready' }
  | { kind: 'station'; stationId: StationId; label: string; pickable: true; tone: 'station' }
  | { kind: 'healing'; label: string; pickable: true; tone: 'healing' }
  | { kind: 'mobilizing'; label: string; pickable: false; tone: 'busy' }
  | { kind: 'combat'; label: string; pickable: false; tone: 'busy' }
  | { kind: 'treasure'; label: string; pickable: false; tone: 'busy' }
  | { kind: 'herb'; label: string; pickable: false; tone: 'busy' }
  | { kind: 'beast'; label: string; pickable: false; tone: 'busy' }

export type MobilizeNotice = {
  text: string
  kind: 'ok' | 'err'
}

export type MobilizationView = {
  id: string
  readyCount: number
  totalCount: number
  statusText: string
  hasStationWorker: boolean
  readyHold: boolean
}

export type SubmitMobilizeInput = {
  target: MobilizeTarget
  workerIds: readonly string[]
  guests?: readonly Worker[]
  runePicks?: RunePickMap
  now?: number
  onCombatLog?: CombatLogSink
}

let pendingNotices: MobilizeNotice[] = []

function pushNotice(text: string, kind: 'ok' | 'err' = 'ok'): void {
  pendingNotices.push({ text, kind })
  if (pendingNotices.length > 16) pendingNotices = pendingNotices.slice(-16)
}

export function takeMobilizeNotices(): MobilizeNotice[] {
  if (!pendingNotices.length) return []
  const copy = pendingNotices
  pendingNotices = []
  return copy
}

export function ensureMobilizations(save: Save): MobilizationOrder[] {
  if (!Array.isArray(save.mobilizations)) save.mobilizations = []
  return save.mobilizations
}

export function hydrateMobilizations(save: Save): void {
  if (!Array.isArray(save.mobilizations)) {
    save.mobilizations = []
    return
  }
  const workerSet = new Set(save.workers.map((w) => w.id))
  const seenWorkers = new Set<string>()
  const valid: MobilizationOrder[] = []
  for (const raw of save.mobilizations) {
    if (!raw || typeof raw !== 'object' || !raw.target || !Array.isArray(raw.workerIds)) continue
    const ids = raw.workerIds.filter((id) => typeof id === 'string' && workerSet.has(id) && !seenWorkers.has(id))
    const guests = Array.isArray(raw.guests) ? raw.guests.filter((g) => g && typeof g.id === 'string') : []
    if (!ids.length && !guests.length) {
      refundReservations(save, raw.reservedItems, raw.reservedVault)
      continue
    }
    for (const id of ids) seenWorkers.add(id)
    valid.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : `mob-${valid.length + 1}-${Date.now()}`,
      target: raw.target,
      workerIds: ids,
      ...(guests.length ? { guests } : {}),
      ...(raw.runes ? { runes: { ...raw.runes } } : {}),
      ...(raw.reservedItems ? { reservedItems: { ...raw.reservedItems } } : {}),
      ...(raw.reservedVault ? { reservedVault: { ...raw.reservedVault } } : {}),
      createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
      ...(raw.readyHold === true ? { readyHold: true } : {}),
    })
  }
  save.mobilizations = valid
}

export function isWorkerReadyToDeploy(save: Save, worker: Worker): boolean {
  if (isAssistWorker(worker)) return true
  if (worker.assignment !== null) return false
  if (isWorkerInCombat(save, worker.id)) return false
  if (isWorkerInTreasureMine(save, worker.id)) return false
  if (isWorkerInHerbPvp(save, worker.id)) return false
  if (isWorkerInBeastPvp(save, worker.id)) return false
  return isFullCombatHp(worker) && isFullWorkshopHp(worker)
}

export function workerMobilizeStatus(save: Save, worker: Worker): WorkerMobilizeStatus {
  if (isAssistWorker(worker)) return { kind: 'ready', label: '空闲', pickable: true, tone: 'ready' }
  if (isWorkerInCombat(save, worker.id)) return { kind: 'combat', label: '战斗中', pickable: false, tone: 'busy' }
  if (isWorkerInTreasureMine(save, worker.id)) return { kind: 'treasure', label: '夺宝中', pickable: false, tone: 'busy' }
  if (isWorkerInHerbPvp(save, worker.id)) return { kind: 'herb', label: '割草中', pickable: false, tone: 'busy' }
  if (isWorkerInBeastPvp(save, worker.id)) return { kind: 'beast', label: '困兽中', pickable: false, tone: 'busy' }
  if (isWorkerMobilizing(save, worker.id)) return { kind: 'mobilizing', label: '待出战', pickable: false, tone: 'busy' }
  if (worker.assignment != null && isStationId(worker.assignment)) {
    const pct = Math.round(Math.min(1, Math.max(0, save.stations[worker.assignment]?.progress ?? 0)) * 100)
    return {
      kind: 'station',
      stationId: worker.assignment,
      label: `${STATION_DEF[worker.assignment].label}中 ${pct}%`,
      pickable: true,
      tone: 'station',
    }
  }
  if (isFullCombatHp(worker) && isFullWorkshopHp(worker)) {
    return { kind: 'ready', label: '空闲', pickable: true, tone: 'ready' }
  }
  const cur = Math.max(0, Math.floor(workerWearHp(worker)))
  const max = Math.max(1, Math.floor(worker.hpMax))
  return { kind: 'healing', label: `回血 ${cur}/${max}`, pickable: true, tone: 'healing' }
}

const STATUS_SORT_WEIGHT: Record<WorkerMobilizeStatus['kind'], number> = {
  ready: 0,
  station: 1,
  healing: 2,
  mobilizing: 3,
  combat: 4,
  treasure: 5,
  herb: 6,
  beast: 7,
}

/** 选人面板全体苦工候选：可勾选（空闲→在岗→回血）排前，外勤占用置底展示状态。 */
export function allMobilizeCandidates(save: Save): Worker[] {
  const roster = save.workers.filter((w) => !isAssistWorker(w))
  return roster
    .map((worker, idx) => ({ worker, idx, weight: STATUS_SORT_WEIGHT[workerMobilizeStatus(save, worker).kind] }))
    .sort((a, b) => a.weight - b.weight || a.idx - b.idx)
    .map((row) => row.worker)
}

export function mobilizationView(save: Save, order: MobilizationOrder | null | undefined): MobilizationView | null {
  if (!order) return null
  const guestCount = order.guests?.length ?? 0
  const totalCount = order.workerIds.length + guestCount
  let readyCount = guestCount
  let hasStationWorker = false
  const waitingLabels: string[] = []
  for (const id of order.workerIds) {
    const worker = save.workers.find((w) => w.id === id)
    if (!worker) continue
    if (isWorkerReadyToDeploy(save, worker)) {
      readyCount += 1
      continue
    }
    const status = workerMobilizeStatus(save, worker)
    const name = worker.name ?? worker.id
    if (worker.assignment != null && isStationId(worker.assignment)) {
      hasStationWorker = true
      waitingLabels.push(`${name}·${STATION_DEF[worker.assignment].label}中`)
    } else if (status.kind === 'healing') {
      waitingLabels.push(`${name}·回血中`)
    } else {
      waitingLabels.push(`${name}·待命`)
    }
  }
  if (order.readyHold) {
    return {
      id: order.id,
      readyCount: totalCount,
      totalCount,
      statusText: `全员就位 ${totalCount}/${totalCount} · 点击立即挑战`,
      hasStationWorker: false,
      readyHold: true,
    }
  }
  const detail = waitingLabels.length ? `（${waitingLabels.slice(0, 2).join('、')}${waitingLabels.length > 2 ? '等' : ''}）` : ''
  return {
    id: order.id,
    readyCount,
    totalCount,
    statusText: `集结中 ${readyCount}/${totalCount} 就位${detail}`,
    hasStationWorker,
    readyHold: false,
  }
}

function needMapToRules(map: EncounterNeedMap): IoRule[] {
  const rules: IoRule[] = []
  for (const [itemId, qty] of Object.entries(map)) {
    if (typeof qty === 'number' && qty > 0) rules.push({ itemId: itemId as ItemId, qty: Math.floor(qty) })
  }
  return rules
}

function refundReservations(
  save: Save,
  items?: Partial<Record<ItemId, number>>,
  vault?: Partial<Record<TreasureId, number>>,
): void {
  if (items) {
    for (const [itemId, qty] of Object.entries(items)) {
      if (typeof qty === 'number' && qty > 0) addToBank(save, itemId as ItemId, Math.floor(qty))
    }
  }
  if (vault) {
    for (const [id, qty] of Object.entries(vault)) {
      if (typeof qty === 'number' && qty > 0) addVault(save, id as TreasureId, Math.floor(qty))
    }
  }
}

function reserveSupplyAndRunes(
  save: Save,
  supplyRules: IoRule[],
  runes: Partial<Record<string, RuneItemId>>,
): { ok: true; reserved: Partial<Record<ItemId, number>> } | { ok: false; reason: string } {
  const collapsed = collapseCosts(supplyRules)
  const missing = missingCosts(save, collapsed)
  if (missing.length > 0) {
    return { ok: false, reason: `货不够：${missingCostLabels(save, collapsed).join('、')}` }
  }
  const reserved: Partial<Record<ItemId, number>> = {}
  for (const io of collapsed) {
    const realItem = resolveNeedPayItem(save, io.itemId)
    const took = takeFromBank(save, realItem, io.qty)
    if (!took.ok) {
      refundReservations(save, reserved)
      return took
    }
    reserved[realItem] = (reserved[realItem] ?? 0) + io.qty
  }
  const runeErr = runePickBlockReason(save, runes)
  if (runeErr) {
    refundReservations(save, reserved)
    return { ok: false, reason: runeErr }
  }
  for (const runeId of Object.values(runes)) {
    if (!runeId || !isRuneItemId(runeId)) continue
    const took = takeFromBank(save, runeId, 1)
    if (!took.ok) {
      refundReservations(save, reserved)
      return took
    }
    reserved[runeId] = (reserved[runeId] ?? 0) + 1
  }
  return { ok: true, reserved }
}

function findBountyIndex(save: Save, encounterId: string): number {
  return (save.encounters ?? []).findIndex((enc) => enc.id === encounterId && enc.kind === 'enemy')
}

function findDungeonEnc(save: Save, encounterId: string): EnemyEncounter | undefined {
  return (save.dungeon?.encounters ?? []).find((enc) => enc.id === encounterId)
}

function sameTargetKey(a: MobilizeTarget, b: MobilizeTarget): boolean {
  if (a.scene !== b.scene) return false
  if (a.scene === 'bounty' && b.scene === 'bounty') return a.encounterId === b.encounterId
  if (a.scene === 'dungeon' && b.scene === 'dungeon') return a.encounterId === b.encounterId
  if (a.scene === 'treasure' && b.scene === 'treasure') return a.mineId === b.mineId
  if (a.scene === 'herb' && b.scene === 'herb') return a.plotIndex === b.plotIndex
  return a.scene === 'beast' && b.scene === 'beast'
}

function maxPartyForTarget(save: Save, target: MobilizeTarget): { ok: true; max: number; supplyRules: IoRule[]; vaultCost?: { id: TreasureId; qty: number } } | { ok: false; reason: string } {
  if (target.scene === 'bounty') {
    const idx = findBountyIndex(save, target.encounterId)
    const enc = idx >= 0 ? (save.encounters[idx] as EnemyEncounter) : undefined
    if (!enc || enc.kind !== 'enemy') return { ok: false, reason: '不是敌人偶遇' }
    if (target.mode === 'start') {
      const st = combatStatus(enc)
      if (st === 'claimed') return { ok: false, reason: '战利品已领取' }
      if (st === 'fighting') return { ok: false, reason: '战斗中' }
      if (st === 'win') return { ok: false, reason: '先领取战利品' }
      const ret = combatReturnBlockReason(enc)
      if (ret) return { ok: false, reason: ret }
      const rules = enc.submitted === true && !enc.combat ? [] : needMapToRules(combatSupplyNeeds(save, enc))
      return { ok: true, max: COMBAT_PARTY_MAX, supplyRules: rules }
    }
    if (target.mode === 'reinforce') {
      if (!canReinforceCombat(enc)) return { ok: false, reason: isFighting(enc) ? `场上已满 ${COMBAT_PARTY_MAX} 人` : '战斗未进行' }
      return { ok: true, max: Math.max(1, COMBAT_PARTY_MAX - fieldFighterCount(enc)), supplyRules: [] }
    }
    if (!isCombatLost(enc)) return { ok: false, reason: '战败后才能再增援' }
    const ret = combatReturnBlockReason(enc)
    if (ret) return { ok: false, reason: ret }
    return { ok: true, max: COMBAT_PARTY_MAX, supplyRules: [] }
  }

  if (target.scene === 'dungeon') {
    const enc = findDungeonEnc(save, target.encounterId)
    if (!enc) return { ok: false, reason: '没有这张地牢订单' }
    if (target.mode === 'start') {
      if (isFighting(enc)) return { ok: false, reason: '战斗中' }
      if (claimDungeonChestBlockReason(save, enc.id) === null) return { ok: false, reason: '先领取地牢宝箱' }
      const used = save.dungeon?.attemptsUsedById?.[enc.id] ?? 0
      if (used >= DUNGEON_ATTEMPTS_PER_DAY) return { ok: false, reason: '今日次数已用完' }
      const ret = combatReturnBlockReason(enc)
      if (ret) return { ok: false, reason: ret }
      return { ok: true, max: DUNGEON_PARTY_MAX, supplyRules: needMapToRules(DUNGEON_NEEDS) }
    }
    if (!canReinforceCombat(enc)) return { ok: false, reason: isFighting(enc) ? `场上已满 ${DUNGEON_PARTY_MAX} 人` : '战斗未进行' }
    return { ok: true, max: Math.max(1, DUNGEON_PARTY_MAX - fieldFighterCount(enc)), supplyRules: [] }
  }

  if (target.scene === 'treasure') {
    const mine = save.treasureMines?.mines?.find((m) => m.id === target.mineId)
    if (!mine) return { ok: false, reason: '没有这个矿洞' }
    if (target.kind === 'mine') {
      if (mine.raid) return { ok: false, reason: '这洞抢夺进行中' }
      if (mine.owner !== 'empty') return { ok: false, reason: '这洞现在不能开采' }
      return { ok: true, max: treasureCrewCap(save), supplyRules: [] }
    }
    if (target.kind === 'raid') {
      if (mine.raid) return { ok: false, reason: '这洞抢夺进行中' }
      if (mine.owner !== 'shadow' || !mine.shadows.length) return { ok: false, reason: '这洞现在不能抢' }
      const stake = raidStakeCost(mine.shadows.length)
      if (vaultQty(save, 'sandGold') < stake) return { ok: false, reason: sandShortTip(stake) }
      return { ok: true, max: TREASURE_RAID_CAP, supplyRules: [], vaultCost: { id: 'sandGold', qty: stake } }
    }
    if (!treasureRaidOpenForReinforce(mine)) return { ok: false, reason: '这洞没有进行中的抢夺' }
    if (vaultQty(save, 'jewel') < TREASURE_REINFORCE_COST) return { ok: false, reason: '珠宝不足' }
    return { ok: true, max: 1, supplyRules: [], vaultCost: { id: 'jewel', qty: TREASURE_REINFORCE_COST } }
  }

  if (target.scene === 'herb') {
    const plot = save.herbPvp?.plots?.[target.plotIndex]
    if (!plot || plot.index !== target.plotIndex) return { ok: false, reason: '没有这块地' }
    if (plot.cleared) return { ok: false, reason: '这块已经除过' }
    if (plot.workerId) return { ok: false, reason: '这块已经有人在除' }
    const activeWeeds = (save.herbPvp?.plots ?? []).filter((p) => p.workerId).length
    const queuedWeeds = mobilizationsOf(save).filter((o) => o.target.scene === 'herb').length
    if (activeWeeds + queuedWeeds >= HERB_PVP_PLAYER_CAP) return { ok: false, reason: '最多同时除 3 块' }
    return { ok: true, max: 1, supplyRules: [] }
  }

  if (save.beastPvp?.killed) return { ok: false, reason: '困兽已被猎杀' }
  if (save.beastPvp?.fight) return { ok: false, reason: '这场还没打完' }
  if ((save.beastPvp?.stamina ?? 0) < BEAST_STAMINA_COST) return { ok: false, reason: '体力不足' }
  return { ok: true, max: BEAST_PARTY_MAX, supplyRules: [] }
}

function executeImmediate(
  save: Save,
  target: MobilizeTarget,
  workerIds: readonly string[],
  guests: readonly Worker[],
  runes: Partial<Record<string, RuneItemId>>,
  now: number,
  onCombatLog?: CombatLogSink,
): ActionResult {
  if (target.scene === 'bounty') {
    const idx = findBountyIndex(save, target.encounterId)
    if (idx < 0) return { ok: false, reason: '不是敌人偶遇' }
    if (target.mode === 'start') return startCombat(save, idx, workerIds, now, onCombatLog, guests, runes)
    if (target.mode === 'reinforce') return reinforceCombat(save, idx, workerIds, now, onCombatLog, guests, runes)
    return reinforceLostCombat(save, idx, workerIds, now, onCombatLog, guests, runes)
  }
  if (target.scene === 'dungeon') {
    if (target.mode === 'start') return startDungeonCombat(save, target.encounterId, workerIds, now, onCombatLog, guests, runes)
    return reinforceDungeonCombat(save, target.encounterId, workerIds, now, onCombatLog, guests, runes)
  }
  if (target.scene === 'treasure') {
    if (target.kind === 'mine') return claimTreasureMine(save, target.mineId, workerIds)
    if (target.kind === 'raid') return startTreasureRaid(save, target.mineId, workerIds, runes)
    return reinforceTreasureRaid(save, target.mineId, workerIds[0] ?? '')
  }
  if (target.scene === 'herb') {
    return startHerbWeed(save, target.plotIndex, workerIds[0] ?? '')
  }
  return startBeastFight(save, workerIds)
}

export function submitMobilization(save: Save, input: SubmitMobilizeInput): ActionResult {
  const now = input.now ?? Date.now()
  const guests = input.guests ?? []
  const uniqueIds = [...new Set(input.workerIds)]
  if (!uniqueIds.length) return { ok: false, reason: '请选择出战苦工' }
  if (uniqueIds.length !== input.workerIds.length) return { ok: false, reason: '不能重复选同一个人' }

  const existing = mobilizationsOf(save).find((o) => sameTargetKey(o.target, input.target))
  if (existing) return { ok: false, reason: '该目标已在集结待出战中' }

  const partyRoster: Worker[] = []
  let allReadyNow = true
  for (const id of uniqueIds) {
    const guest = guests.find((g) => g.id === id && isAssistWorker(g))
    if (guest) continue
    const worker = save.workers.find((w) => w.id === id && !isAssistWorker(w))
    if (!worker) return { ok: false, reason: '没有这个苦工' }
    const st = workerMobilizeStatus(save, worker)
    if (!st.pickable) return { ok: false, reason: `${worker.name ?? worker.id} ${st.label}` }
    if (!isWorkerReadyToDeploy(save, worker)) allReadyNow = false
    partyRoster.push(worker)
  }

  const runes = confirmableRunePicks(save, input.runePicks, uniqueIds)

  // 全员空闲满血：直接走 0 秒快车道立即出战
  if (allReadyNow) {
    return executeImmediate(save, input.target, uniqueIds, guests, runes, now, input.onCombatLog)
  }

  // 含工坊在岗或营地回血苦工：校验目标、预留物资与符文，登记待出战集结单
  const spec = maxPartyForTarget(save, input.target)
  if (!spec.ok) return spec
  if (uniqueIds.length > spec.max) return { ok: false, reason: `最多选 ${spec.max} 人` }

  if (input.target.scene === 'herb') {
    const plot = save.herbPvp?.plots?.[input.target.plotIndex]
    const w = partyRoster[0]
    if (plot && w) {
      const cost = herbWeedCost(herbWorkerCounters(w.combatAttrs, plot.weakness), w)
      if ((save.herbPvp?.stamina ?? 0) < cost) return { ok: false, reason: '体力不足' }
    }
  }

  const res = reserveSupplyAndRunes(save, spec.supplyRules, runes)
  if (!res.ok) return res

  const reservedVault: Partial<Record<TreasureId, number>> = {}
  if (spec.vaultCost) {
    if (!trySpendVault(save, spec.vaultCost.id, spec.vaultCost.qty)) {
      refundReservations(save, res.reserved)
      return { ok: false, reason: `${spec.vaultCost.id === 'sandGold' ? '砂金' : '珠宝'}不足` }
    }
    reservedVault[spec.vaultCost.id] = spec.vaultCost.qty
  }

  const rosterIds = partyRoster.map((w) => w.id)
  const pickedGuests = guests.filter((g) => uniqueIds.includes(g.id)).map((g) => clonePlain(g))
  for (const id of rosterIds) clearWorkerNew(save, id)

  const list = ensureMobilizations(save)
  list.push({
    id: `mob-${save.elapsedS}-${list.length + 1}-${Math.floor(now % 100000)}`,
    target: clonePlain(input.target),
    workerIds: rosterIds,
    ...(pickedGuests.length ? { guests: pickedGuests } : {}),
    ...(Object.keys(runes).length ? { runes } : {}),
    ...(Object.keys(res.reserved).length ? { reservedItems: res.reserved } : {}),
    ...(Object.keys(reservedVault).length ? { reservedVault } : {}),
    createdAt: now,
  })
  return {
    ok: true,
    mobilized: true,
    message: '已标记待出战，空闲满血后自动出征',
  }
}

function isReinforceTarget(target: MobilizeTarget): boolean {
  if (target.scene === 'bounty' && target.mode === 'reinforce') return true
  if (target.scene === 'dungeon' && target.mode === 'reinforce') return true
  if (target.scene === 'treasure' && target.kind === 'reinforce') return true
  return false
}

function checkTargetStillWaiting(save: Save, target: MobilizeTarget): string | null {
  if (target.scene === 'bounty') {
    const idx = findBountyIndex(save, target.encounterId)
    const enc = idx >= 0 ? (save.encounters[idx] as EnemyEncounter) : undefined
    if (!enc) return '悬赏目标已刷新'
    if (target.mode === 'reinforce') return canReinforceCombat(enc) ? null : '战斗已结束或满员'
    if (target.mode === 'loseReinforce') return isCombatLost(enc) ? null : '战局状态已变更'
    const st = combatStatus(enc)
    return st === 'idle' ? null : '悬赏状态已变更'
  }
  if (target.scene === 'dungeon') {
    const enc = findDungeonEnc(save, target.encounterId)
    if (!enc) return '地牢已跨日刷新'
    if (target.mode === 'reinforce') return canReinforceCombat(enc) ? null : '地牢战斗已结束或满员'
    const used = save.dungeon?.attemptsUsedById?.[enc.id] ?? 0
    if (used >= DUNGEON_ATTEMPTS_PER_DAY || isFighting(enc)) return '地牢今日次数已变更'
    return null
  }
  if (target.scene === 'treasure') {
    const mine = save.treasureMines?.mines?.find((m) => m.id === target.mineId)
    if (!mine) return '矿洞已消失'
    if (target.kind === 'mine') return mine.owner === 'empty' && !mine.raid ? null : '矿洞已被抢占'
    if (target.kind === 'raid') return mine.owner === 'shadow' && !mine.raid && mine.shadows.length > 0 ? null : '矿洞守军已变更'
    return treasureRaidOpenForReinforce(mine) ? null : '抢夺已结束'
  }
  if (target.scene === 'herb') {
    const plot = save.herbPvp?.plots?.[target.plotIndex]
    if (!plot || plot.cleared || plot.workerId) return '该草地已被清理或占用'
    return null
  }
  if (save.beastPvp?.killed) return '困兽已被猎杀'
  if (save.beastPvp?.fight) return '困兽正在交战中'
  return null
}

export type StepMobilizeOpts = {
  onCombatLog?: CombatLogSink
  beastPanelActive?: boolean
  forceLaunchBeast?: boolean
  offline?: boolean
}

export function stepMobilizations(save: Save, now = Date.now(), opts: StepMobilizeOpts = {}): void {
  const list = mobilizationsOf(save)
  if (!list.length) return

  const keep: MobilizationOrder[] = []
  for (const order of [...list]) {
    // 先清理已被移除的异常 workerId
    order.workerIds = order.workerIds.filter((id) => save.workers.some((w) => w.id === id))
    const guestIds = (order.guests ?? []).map((g) => g.id)
    if (!order.workerIds.length && !guestIds.length) {
      refundReservations(save, order.reservedItems, order.reservedVault)
      continue
    }

    const invalidReason = checkTargetStillWaiting(save, order.target)
    if (invalidReason) {
      refundReservations(save, order.reservedItems, order.reservedVault)
      if (!opts.offline) pushNotice(`${invalidReason}，已取消待出战并退回物资`, 'err')
      continue
    }

    // 待出战苦工若已回营休息但差少量体力/劳损，且营地备有伙食，则吃 1 份补足体力
    for (const id of order.workerIds) {
      const w = save.workers.find((row) => row.id === id)
      if (w && w.assignment === null && !isWorkerReadyToDeploy(save, w)) {
        offerMobilizeFood(save, id, now)
      }
    }

    // 战中增援：谁先空闲满血谁立即单兵出发
    if (isReinforceTarget(order.target)) {
      const readyIds = order.workerIds.filter((id) => {
        const w = save.workers.find((row) => row.id === id)
        return !!w && isWorkerReadyToDeploy(save, w)
      })
      const sendIds = [...readyIds, ...guestIds]
      if (!sendIds.length) {
        keep.push(order)
        continue
      }
      const sendRunes: Partial<Record<string, RuneItemId>> = {}
      for (const id of sendIds) {
        const r = order.runes?.[id]
        if (r && order.reservedItems?.[r] && order.reservedItems[r]! > 0) {
          addToBank(save, r, 1)
          order.reservedItems[r]! -= 1
          if (order.reservedItems[r]! <= 0) delete order.reservedItems[r]
          sendRunes[id] = r
          if (order.runes) delete order.runes[id]
        }
      }
      if (order.target.scene === 'treasure' && order.reservedVault?.jewel) {
        addVault(save, 'jewel', order.reservedVault.jewel)
        delete order.reservedVault.jewel
      }
      const res = executeImmediate(save, order.target, sendIds, order.guests ?? [], sendRunes, now, opts.onCombatLog)
      if (!res.ok) {
        // 回滚本次未发出的预留
        for (const r of Object.values(sendRunes)) {
          if (r && bankQty(save, r) > 0 && takeFromBank(save, r, 1).ok) {
            if (!order.reservedItems) order.reservedItems = {}
            order.reservedItems[r] = (order.reservedItems[r] ?? 0) + 1
          }
        }
        refundReservations(save, order.reservedItems, order.reservedVault)
        if (!opts.offline) pushNotice(`增援取消：${res.reason}`, 'err')
        continue
      }
      order.workerIds = order.workerIds.filter((id) => !readyIds.includes(id))
      order.guests = []
      if (order.workerIds.length > 0) {
        keep.push(order)
      } else {
        refundReservations(save, order.reservedItems, order.reservedVault)
        if (!opts.offline) pushNotice('待出战增援已自动入场', 'ok')
      }
      continue
    }

    // 开战集结单：全队到齐同一秒整队发兵
    const allReady = order.workerIds.every((id) => {
      const w = save.workers.find((row) => row.id === id)
      return !!w && isWorkerReadyToDeploy(save, w)
    })
    if (!allReady) {
      order.readyHold = false
      keep.push(order)
      continue
    }

    // 困兽手操保护：未开自动且不在困兽页时，锁住就位等玩家点回开打
    if (
      order.target.scene === 'beast' &&
      !save.beastPvp?.auto &&
      !opts.beastPanelActive &&
      !opts.forceLaunchBeast
    ) {
      if (!order.readyHold && !opts.offline) {
        pushNotice('困兽编队已全员就位，进入困兽即可开战', 'ok')
      }
      order.readyHold = true
      keep.push(order)
      continue
    }

    // 全员就位：先把预留物资与金库货币回灌，再调原生开战扣取，确保零损耗闭环
    refundReservations(save, order.reservedItems, order.reservedVault)
    const sendIds = [...order.workerIds, ...guestIds]
    const res = executeImmediate(
      save,
      order.target,
      sendIds,
      order.guests ?? [],
      order.runes ?? {},
      now,
      opts.onCombatLog,
    )
    if (!res.ok) {
      if (!opts.offline) pushNotice(`待出战取消：${res.reason}`, 'err')
      continue
    }
    if (!opts.offline) pushNotice('待出战编队集结完毕，已自动出征！', 'ok')
  }

  save.mobilizations = keep
}

/** 取消集结：100% 原路退回预留门票物资、符文与金库货币，释放苦工回常驻轮班。 */
export function cancelMobilizeOrder(save: Save, orderId: string): ActionResult {
  const list = ensureMobilizations(save)
  const idx = list.findIndex((o) => o.id === orderId)
  if (idx < 0) return { ok: false, reason: '该集结已完成或不存在' }
  const [order] = list.splice(idx, 1)
  refundReservations(save, order.reservedItems, order.reservedVault)
  pullWaitingManualRounds(save)
  assignRestingToFirstEmpty(save)
  return { ok: true, message: '已取消待出战，预留物资已全额退回' }
}

/** 卡片「强征」：立即中断队内工坊在岗苦工的当前轮次撤回营地（退回未完轮次的持续劳损、保留工坊排队数），其他苦工顶班，若满血则当场发兵！ */
export function forceMobilizeOrder(
  save: Save,
  orderId: string,
  now = Date.now(),
  onCombatLog?: CombatLogSink,
): ActionResult {
  const order = mobilizationsOf(save).find((o) => o.id === orderId)
  if (!order) return { ok: false, reason: '该集结已完成或不存在' }

  for (const id of order.workerIds) {
    const worker = save.workers.find((w) => w.id === id)
    if (!worker || worker.assignment == null || !isStationId(worker.assignment)) continue
    const stationId = worker.assignment
    const station = save.stations[stationId]
    // 上岗苦工进站时必为满血无劳损；若本轮未触发随机惊吓，半途预扣的持续劳损全额退回满血
    if (!station.wearScareHit) {
      worker.hp = worker.hpMax
      worker.fatigueDebt = 0
    } else {
      worker.fatigueDebt = 0
    }
    worker.assignment = null
    station.progress = 0
    station.stallReason = null
    resetStationWearCycle(save, stationId)
    sendWorkerToRestTail(save, worker.id)
    offerRestFood(save, worker.id, now)
  }

  // 空出的工坊立即由营地其他非待出战满血苦工顶班，不浪费手动排队轮次
  pullWaitingManualRounds(save)
  assignRestingToFirstEmpty(save)

  stepMobilizations(save, now, { onCombatLog, beastPanelActive: true, forceLaunchBeast: true })
  takeMobilizeNotices()
  const stillWaiting = mobilizationsOf(save).some((o) => o.id === orderId)
  return {
    ok: true,
    message: stillWaiting ? '已强征回营补血，满血即刻出征' : '已强征苦工立即出征！',
  }
}

/** 困兽面板点击就位横幅或切回困兽页时，释放已就位的困兽集结单开打。 */
export function launchReadyBeastMobilization(save: Save, now = Date.now()): ActionResult {
  const order = mobilizationsOf(save).find((o) => o.target.scene === 'beast')
  if (!order) return { ok: false, reason: '没有待出战的困兽编队' }
  stepMobilizations(save, now, { beastPanelActive: true, forceLaunchBeast: true })
  takeMobilizeNotices()
  if (mobilizationsOf(save).some((o) => o.id === order.id)) {
    return { ok: false, reason: '尚有苦工未就位' }
  }
  return { ok: true, message: '困兽编队出战！' }
}
