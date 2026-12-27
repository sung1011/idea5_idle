import { grantKnightXp } from './knightLevel'
import { MAIN_LOOT_CLAIMS_GOAL, normalizeMainChapter } from './mainChapter'
import { isModuleUnlocked } from './moduleUnlock'
import { knightLevelOf, unlockedStationIds } from './stationUnlock'
import { PLAYABLE_STATION_IDS, STATION_DEF } from './tables'
import type {
  ActionResult,
  DailyCommissionKind,
  DailyCommissionSlot,
  DailyCommissionState,
  Save,
  StationId,
} from './types'

export const DAILY_COMMISSION_SLOT_COUNT = 3
export const COMMISSION_BONUS_STEP = 3
export const COMMISSION_BONUS_DIAMONDS = 15
export const COMMISSION_REFRESH_COOLDOWN_S = 30

export type DailyCommissionView = {
  id: string
  kind: DailyCommissionKind
  title: string
  desc: string
  current: number
  target: number
  done: boolean
  gold: number
  diamonds: number
  xp: number
}

function nextCommissionRoll(state: DailyCommissionState): number {
  let x = (Math.floor(state.seed) || 13579) | 0
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  const u = (x >>> 0) || 24681
  state.seed = u
  return (u % 1_000_000) / 1_000_000
}

export function commissionMetricOf(
  save: Save,
  kind: DailyCommissionKind,
  stationId?: StationId,
): number {
  if (kind === 'stationCycles') {
    const id = stationId ?? 'herbalism'
    return Math.max(0, Math.floor(save.stations?.[id]?.completed ?? 0))
  }
  if (kind === 'totalCycles') {
    let sum = 0
    for (const id of PLAYABLE_STATION_IDS) {
      sum += Math.max(0, Math.floor(save.stations?.[id]?.completed ?? 0))
    }
    return sum
  }
  if (kind === 'combatDepart') {
    const dep = Math.max(0, Math.floor(save.departCount ?? 0))
    const dng = Math.max(0, Math.floor(save.guideQuestStats?.dungeonRuns ?? 0))
    return dep + dng
  }
  if (kind === 'marketDeal') {
    return Math.max(0, Math.floor(save.guideQuestStats?.marketDeals ?? 0))
  }
  // bountyOrExplore：跨章时 mainLootClaims 会归零，需累加已完成章节战利品数保持单调递增
  const chapterCleared = Math.max(0, normalizeMainChapter(save.mainChapter) - 1) * MAIN_LOOT_CLAIMS_GOAL
  const loot = Math.max(0, Math.floor(save.mainLootClaims ?? 0))
  const exp = Math.max(0, Math.floor(save.exploreCount ?? 0))
  return chapterCleared + loot + exp
}

function buildSlot(
  save: Save,
  state: DailyCommissionState,
  slotIndex: number,
  avoidKinds: Set<string>,
): DailyCommissionSlot {
  const lv = knightLevelOf(save)
  const openStations = unlockedStationIds(save)
  const marketOpen = isModuleUnlocked(save, 'market')

  // Slot 0 leans station-specific, Slot 1 leans total workshop output, Slot 2 leans PVE/Market loop
  const pool: { kind: DailyCommissionKind; stationId?: StationId }[] = []
  for (const st of openStations) {
    pool.push({ kind: 'stationCycles', stationId: st })
  }
  pool.push({ kind: 'totalCycles' })
  pool.push({ kind: 'combatDepart' })
  pool.push({ kind: 'bountyOrExplore' })
  if (marketOpen) pool.push({ kind: 'marketDeal' })

  const filtered = pool.filter((cand) => {
    const key = cand.stationId ? `${cand.kind}:${cand.stationId}` : cand.kind
    return !avoidKinds.has(key)
  })
  const candidates = filtered.length > 0 ? filtered : pool
  let pick = candidates[Math.min(candidates.length - 1, Math.floor(nextCommissionRoll(state) * candidates.length))]!

  // Deterministic starter variété on brand-new save first 3 slots
  if (state.nextId <= DAILY_COMMISSION_SLOT_COUNT) {
    if (slotIndex === 0) {
      const st = openStations[openStations.length - 1] ?? 'herbalism'
      pick = { kind: 'stationCycles', stationId: st }
    } else if (slotIndex === 1) {
      pick = { kind: 'totalCycles' }
    } else {
      pick = marketOpen ? { kind: 'marketDeal' } : { kind: 'bountyOrExplore' }
    }
  }

  let target = 1
  let gold = 36 + lv * 3
  let diamonds = 6
  let xp = 18

  if (pick.kind === 'stationCycles') {
    target = 2 + Math.floor(nextCommissionRoll(state) * 2) // 2 or 3 cycles
    gold = 35 + lv * 3
    diamonds = 6
    xp = 18
  } else if (pick.kind === 'totalCycles') {
    target = 4 + Math.floor(nextCommissionRoll(state) * 3) // 4..6 cycles
    gold = 45 + lv * 4
    diamonds = 8
    xp = 22
  } else if (pick.kind === 'combatDepart') {
    target = 1
    gold = 45 + lv * 4
    diamonds = 8
    xp = 22
  } else if (pick.kind === 'marketDeal') {
    target = 1
    gold = 50 + lv * 4
    diamonds = 10
    xp = 24
  } else {
    target = 1
    gold = 45 + lv * 4
    diamonds = 8
    xp = 22
  }

  const id = `comm-${state.nextId}`
  state.nextId += 1
  return {
    id,
    kind: pick.kind,
    ...(pick.stationId ? { stationId: pick.stationId } : {}),
    baseline: commissionMetricOf(save, pick.kind, pick.stationId),
    target,
    gold,
    diamonds,
    xp,
  }
}

export function blankDailyCommissions(): DailyCommissionState {
  return {
    seed: 13579,
    nextId: 1,
    completedCount: 0,
    refreshReadyAtS: 0,
    slots: [],
  }
}

export function ensureDailyCommissions(save: Save): DailyCommissionState {
  if (!save.dailyCommissions || typeof save.dailyCommissions !== 'object') {
    save.dailyCommissions = blankDailyCommissions()
  }
  const state = save.dailyCommissions
  if (!Number.isFinite(state.seed) || state.seed === 0) state.seed = 13579
  if (!Number.isFinite(state.nextId) || state.nextId < 1) state.nextId = 1
  if (!Number.isFinite(state.completedCount) || state.completedCount < 0) state.completedCount = 0
  if (!Number.isFinite(state.refreshReadyAtS) || state.refreshReadyAtS < 0) state.refreshReadyAtS = 0
  if (!Array.isArray(state.slots)) state.slots = []

  const used = new Set<string>()
  for (const s of state.slots) {
    used.add(s.stationId ? `${s.kind}:${s.stationId}` : s.kind)
  }
  while (state.slots.length < DAILY_COMMISSION_SLOT_COUNT) {
    const slot = buildSlot(save, state, state.slots.length, used)
    used.add(slot.stationId ? `${slot.kind}:${slot.stationId}` : slot.kind)
    state.slots.push(slot)
  }
  if (state.slots.length > DAILY_COMMISSION_SLOT_COUNT) {
    state.slots = state.slots.slice(0, DAILY_COMMISSION_SLOT_COUNT)
  }
  return state
}

export function hydrateDailyCommissions(save: Save): void {
  const raw = save.dailyCommissions
  if (!raw || typeof raw !== 'object') {
    save.dailyCommissions = blankDailyCommissions()
    ensureDailyCommissions(save)
    return
  }
  const validKinds = new Set<DailyCommissionKind>([
    'stationCycles',
    'totalCycles',
    'combatDepart',
    'bountyOrExplore',
    'marketDeal',
  ])
  const validStations = new Set<string>(PLAYABLE_STATION_IDS)
  const slots: DailyCommissionSlot[] = Array.isArray(raw.slots)
    ? raw.slots
        .filter((s): s is DailyCommissionSlot => Boolean(s && typeof s === 'object' && validKinds.has(s.kind)))
        .map((s, idx) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `comm-${idx + 1}`,
          kind: s.kind,
          ...(s.stationId && validStations.has(s.stationId) ? { stationId: s.stationId } : {}),
          baseline: Number.isFinite(s.baseline) ? Math.max(0, Math.floor(s.baseline)) : 0,
          target: Number.isFinite(s.target) && s.target >= 1 ? Math.floor(s.target) : 1,
          gold: Number.isFinite(s.gold) && s.gold >= 0 ? Math.floor(s.gold) : 35,
          diamonds: Number.isFinite(s.diamonds) && s.diamonds >= 0 ? Math.floor(s.diamonds) : 6,
          xp: Number.isFinite(s.xp) && s.xp >= 0 ? Math.floor(s.xp) : 18,
        }))
    : []
  save.dailyCommissions = {
    seed: Number.isFinite(raw.seed) && raw.seed !== 0 ? Math.floor(raw.seed) : 13579,
    nextId: Number.isFinite(raw.nextId) && raw.nextId >= 1 ? Math.floor(raw.nextId) : slots.length + 1,
    completedCount: Number.isFinite(raw.completedCount) && raw.completedCount >= 0 ? Math.floor(raw.completedCount) : 0,
    refreshReadyAtS: Number.isFinite(raw.refreshReadyAtS) && raw.refreshReadyAtS >= 0 ? raw.refreshReadyAtS : 0,
    slots,
  }
  ensureDailyCommissions(save)
}

function describeSlot(slot: DailyCommissionSlot): { title: string; desc: string } {
  if (slot.kind === 'stationCycles') {
    const label = STATION_DEF[slot.stationId ?? 'herbalism'].label
    return {
      title: `${label}赶工`,
      desc: `${label}站完成 ${slot.target} 轮产出`,
    }
  }
  if (slot.kind === 'totalCycles') {
    return {
      title: '工坊轮转',
      desc: `任意生产站合计完成 ${slot.target} 轮产出`,
    }
  }
  if (slot.kind === 'combatDepart') {
    return {
      title: '整军出征',
      desc: `派出队伍参加悬赏或地牢 ${slot.target} 次`,
    }
  }
  if (slot.kind === 'marketDeal') {
    return {
      title: '市集交货',
      desc: `在集市完成 ${slot.target} 笔订单交易`,
    }
  }
  return {
    title: '斥候巡猎',
    desc: `领取悬赏战利品或探索悬赏板 ${slot.target} 次`,
  }
}

export function dailyCommissionViews(save: Save): DailyCommissionView[] {
  const state = ensureDailyCommissions(save)
  return state.slots.map((slot) => {
    const metric = commissionMetricOf(save, slot.kind, slot.stationId)
    const current = Math.min(slot.target, Math.max(0, metric - slot.baseline))
    const copy = describeSlot(slot)
    return {
      id: slot.id,
      kind: slot.kind,
      title: copy.title,
      desc: copy.desc,
      current,
      target: slot.target,
      done: current >= slot.target,
      gold: slot.gold,
      diamonds: slot.diamonds,
      xp: slot.xp,
    }
  })
}

export function claimableDailyCommissionCount(save: Save): number {
  return dailyCommissionViews(save).filter((row) => row.done).length
}

export function dailyCommissionBonusProgress(save: Save): {
  step: number
  need: number
  bonusDiamonds: number
  completedTotal: number
} {
  const state = ensureDailyCommissions(save)
  return {
    step: state.completedCount % COMMISSION_BONUS_STEP,
    need: COMMISSION_BONUS_STEP,
    bonusDiamonds: COMMISSION_BONUS_DIAMONDS,
    completedTotal: state.completedCount,
  }
}

export function commissionRefreshRemainS(save: Save): number {
  const state = ensureDailyCommissions(save)
  return Math.max(0, Math.ceil(state.refreshReadyAtS - (save.elapsedS ?? 0)))
}

export function claimDailyCommission(save: Save, slotId: string): ActionResult {
  const state = ensureDailyCommissions(save)
  const idx = state.slots.findIndex((s) => s.id === slotId)
  if (idx < 0) return { ok: false, reason: '找不到该委托' }
  const slot = state.slots[idx]!
  const metric = commissionMetricOf(save, slot.kind, slot.stationId)
  if (metric - slot.baseline < slot.target) {
    return { ok: false, reason: '委托目标尚未达成' }
  }

  save.gold += slot.gold
  save.diamonds += slot.diamonds
  grantKnightXp(save, slot.xp)
  state.completedCount += 1

  let bonusMsg = ''
  if (state.completedCount % COMMISSION_BONUS_STEP === 0) {
    save.diamonds += COMMISSION_BONUS_DIAMONDS
    bonusMsg = ` · 满${COMMISSION_BONUS_STEP}单犒赏 +${COMMISSION_BONUS_DIAMONDS}钻`
  }

  const otherUsed = new Set<string>()
  state.slots.forEach((s, i) => {
    if (i !== idx) otherUsed.add(s.stationId ? `${s.kind}:${s.stationId}` : s.kind)
  })
  state.slots[idx] = buildSlot(save, state, idx, otherUsed)

  return {
    ok: true,
    message: `委托领赏：金币 +${slot.gold}、钻石 +${slot.diamonds}、经验 +${slot.xp}${bonusMsg}`,
  }
}

export function refreshDailyCommissions(save: Save): ActionResult {
  const state = ensureDailyCommissions(save)
  const remain = commissionRefreshRemainS(save)
  if (remain > 0) {
    return { ok: false, reason: `${remain} 秒后可免费换一批` }
  }
  const used = new Set<string>()
  const nextSlots: DailyCommissionSlot[] = []
  for (let i = 0; i < DAILY_COMMISSION_SLOT_COUNT; i += 1) {
    const slot = buildSlot(save, state, i, used)
    used.add(slot.stationId ? `${slot.kind}:${slot.stationId}` : slot.kind)
    nextSlots.push(slot)
  }
  state.slots = nextSlots
  state.refreshReadyAtS = (save.elapsedS ?? 0) + COMMISSION_REFRESH_COOLDOWN_S
  return { ok: true, message: '已刷新 3 项部落委托' }
}
