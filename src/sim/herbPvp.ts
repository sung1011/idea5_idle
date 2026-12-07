import { addToBank } from './bank'
import { noteHerbAssign, noteHerbPayout, noteHerbPrecious } from './mainlineStats'
import { playerDisplayName } from './playerName'
import { applyDownedReturn, isWorkerInCombat, workerLiveStats } from './combat'
import {
  COMBAT_ATTR_LABEL,
  combatAttrSlotCount,
  isCombatAttrId,
  pickDistinctAttrs,
  rollCombatWeakness,
  scaledAttackDamage,
  uniqueCombatAttrs,
  workerMatchesWeakness,
} from './combatAttrs'
import { offerRestFood } from './food'
import { beastPvpBlockReason } from './beastPvpQuery'
import { isWorkerInHerbPvp } from './herbPvpQuery'
import { grantKnightXp, knightXpForRank } from './knightLevel'
import { pvpRankDiamonds } from './pvpRankDiamonds'
import { pushMessage } from './messages'
import { pickMineAvatarId, pickSnapshotPlayerName, addVault } from './treasureMine'
import { treasureMineBlockReason } from './treasureMineQuery'
import { HERBALISM_DROP_TABLE, ITEM_DEF } from './tables'
import type {
  ActionResult,
  CombatAttrId,
  HerbOfflineNote,
  HerbPlot,
  HerbPlotKind,
  HerbPvpState,
  HerbRival,
  ItemId,
  QualityTier,
  Save,
  Worker,
} from './types'
import {
  applyHerbCrashTaken,
  applyHerbDayVault,
  applyRaceTalentReduction,
  herbStaminaCut,
  herbWeedTimeCut,
} from './raceTalent'
import { isFullWorkshopHp } from './workshopHp'

/** 一组固定 49 个假玩家，加上玩家共 50 人。 */
export const HERB_PVP_RIVAL_COUNT = 49
export const HERB_PVP_MAP_SIZE = 8
export const HERB_PVP_PLOT_COUNT = HERB_PVP_MAP_SIZE * HERB_PVP_MAP_SIZE
/** 不克制时一块地 3 分钟。 */
export const HERB_PVP_WEED_S = 3 * 60
/** 苦工克制这块地的弱点时，2 分钟割完。 */
export const HERB_PVP_WEED_FAST_S = 2 * 60
/** 玩家同时最多占 3 块，每块 1 人。 */
export const HERB_PVP_PLAYER_CAP = 3
export const HERB_PVP_STAMINA_MAX = 100
/** 不克制时开始除一块花的体力。空地直接扣；撞上人只有打死并抢到地才扣。 */
export const HERB_PVP_WEED_COST = 10
/** 克制这块地的弱点时只扣 7 点。产出不变。 */
export const HERB_PVP_WEED_FAST_COST = 7
/** 玩法说明和派去这块地时都用这一句。 */
export const HERB_PVP_COUNTER_RULE = '苦工克制这块地的弱点：割草 2 分钟、只扣 7 点体力'
/** 每 3 分钟回 1 点体力，离线也走。 */
export const HERB_PVP_STAMINA_REGEN_S = 3 * 60
/**
 * 体力刻度。2 = 上限 100、除草 10、每 3 分钟回 1。
 * 缺或更小的已有棋盘按旧刻度迁一次。
 */
export const HERB_PVP_STAMINA_REV = 2
/** 旧刻度：上限 10，每 30 分钟回 1。一点旧体力等于 10 点新体力。 */
const HERB_PVP_STAMINA_LEGACY_MAX = 10
const HERB_PVP_STAMINA_LEGACY_SCALE = 10
const HERB_PVP_STAMINA_LEGACY_REGEN_S = 30 * 60

export const HERB_PVP_BARREN_P = 0.35
export const HERB_PVP_COMMON_P = 0.4
export const HERB_PVP_PRECIOUS_P = 0.15
/** 草地产出侦测的概率。每次 1 个，不再分格数。 */
export const HERB_PVP_PROBE_P = 0.1
/** 开局赠送的侦测个数。 */
export const HERB_PVP_START_PROBES = 3
/** 2 = 旧的 1/2/4 格已清掉，侦测个数定为开局的 3 个。只迁一次，不按旧个数相加。 */
export const HERB_PVP_PROBE_REV = 2
export const HERB_PVP_COMMON_QTY_MIN = 1
export const HERB_PVP_COMMON_QTY_MAX = 3
export const HERB_PVP_PRECIOUS_LOW_P = 0.6
export const HERB_PVP_PRECIOUS_MID_P = 0.3
export const HERB_PVP_PRECIOUS_LOW_SCORE = 20
export const HERB_PVP_PRECIOUS_MID_SCORE = 40
export const HERB_PVP_PRECIOUS_HIGH_SCORE = 80

/** 同时在线 5～8。少过 5 人就提前把还在休息的人拉上来。每人一次在线 10～30 分钟，占 1～3 块。 */
export const HERB_PVP_RIVAL_ONLINE_MIN = 5
export const HERB_PVP_RIVAL_ONLINE_MAX = 8
export const HERB_PVP_SESSION_MIN_S = 10 * 60
export const HERB_PVP_SESSION_MAX_S = 30 * 60
export const HERB_PVP_RIVAL_PLOTS_MIN = 1
export const HERB_PVP_RIVAL_PLOTS_MAX = 3
export const HERB_PVP_TARGET_REROLL_S = 10 * 60
/** 下线后休息 2～8 小时再来。 */
export const HERB_PVP_RIVAL_REST_MIN_S = 2 * 3600
export const HERB_PVP_RIVAL_REST_MAX_S = 8 * 3600
/**
 * 玩家正在除草、且有假玩家在线时，平均约 90 分钟才判定一次撞车。
 * 在线人数保持在 5～8，所以玩家在除的时候大致按这个间隔碰到一次。
 */
export const HERB_PVP_BUMP_MEAN_S = 90 * 60

const BEIJING_SHIFT_MS = 8 * 3600 * 1000

export type HerbRankReward = {
  label: string
  maxRank: number
  sandGold: number
  jewel: number
  jade: number
  probes: number
}

/**
 * 日结五档。第 1 名砂金大约两次守洞缴获（30）再多一点，仍低于刷新价 100；
 * 古玉远低于战旗第一档 150，珠宝低于加固 60。名次越低越少，五档都有砂金、珠宝、古玉和至少 1 个侦测。
 */
export const HERB_PVP_RANK_REWARDS: readonly HerbRankReward[] = [
  { label: '第1名', maxRank: 1, sandGold: 80, jewel: 24, jade: 6, probes: 4 },
  { label: '第2–3名', maxRank: 3, sandGold: 48, jewel: 14, jade: 3, probes: 3 },
  { label: '第4–10名', maxRank: 10, sandGold: 28, jewel: 8, jade: 2, probes: 2 },
  { label: '第11–25名', maxRank: 25, sandGold: 14, jewel: 4, jade: 1, probes: 1 },
  { label: '第26–50名', maxRank: 50, sandGold: 6, jewel: 2, jade: 1, probes: 1 },
]

export type HerbRankRow = {
  id: string
  name: string
  avatarId: string
  score: number
  rank: number
  self: boolean
}

export type HerbPvpNotice = { text: string; kind: 'ok' | 'err' }

/** 割完一块地的表现事件。离线补算不产生。 */
export type HerbClearEvent = {
  plotIndex: number
  tone: 'self' | 'rival'
  text: string
  alert: boolean
}

/** 一场撞车的表现。血量和伤害是这一下结算后的结果，不另算。离线补算不产生。 */
export type HerbClashFighter = {
  name: string
  avatarId: string
  classId: string
  hpMax: number
  hpStart: number
  hpEnd: number
  /** 我方种族。缺省时界面按 id 兜底，不报错。 */
  race?: string
  qualityTier?: number
  workerId?: string
}

export type HerbClashResult = 'took' | 'lost' | 'held'

export type HerbClashEvent = {
  plotIndex: number
  attacker: 'player' | 'rival'
  player: HerbClashFighter
  rival: HerbClashFighter
  playerDamage: number
  rivalDamage: number
  result: HerbClashResult
}

export function herbClashResultText(result: HerbClashResult): string {
  if (result === 'took') return '抢下这块地'
  if (result === 'lost') return '没打过'
  return '还在除'
}

/** 地块上常驻的对手。血量读对手当前值，不另存一份。 */
export type HerbPlotSpot = {
  rivalId: string
  name: string
  avatarId: string
  hp: number
  hpMax: number
}

const notices: HerbPvpNotice[] = []
const clearEvents: HerbClearEvent[] = []
const clashEvents: HerbClashEvent[] = []
let herbRollOverride: (() => number) | null = null

/** 测试用。测完必须传 null。 */
export function setHerbRollOverride(fn: (() => number) | null): void {
  herbRollOverride = fn
}

export function takeHerbPvpNotices(): HerbPvpNotice[] {
  if (!notices.length) return []
  return notices.splice(0, notices.length)
}

export function takeHerbClearEvents(): HerbClearEvent[] {
  if (!clearEvents.length) return []
  return clearEvents.splice(0, clearEvents.length)
}

/** 切回割草页时丢掉离开期间攒下的动画，避免连播。 */
export function discardHerbClearEvents(): void {
  clearEvents.length = 0
}

export function takeHerbClashEvents(): HerbClashEvent[] {
  if (!clashEvents.length) return []
  return clashEvents.splice(0, clashEvents.length)
}

/** 切回割草页时丢掉离开期间的撞车，不回放。 */
export function discardHerbClashEvents(): void {
  clashEvents.length = 0
}

export function herbClearText(plot: Pick<HerbPlot, 'kind' | 'payload' | 'qty'>): string {
  if (plot.kind === 'common' && plot.payload in ITEM_DEF && plot.qty > 0) {
    return `${ITEM_DEF[plot.payload as ItemId].label} ×${plot.qty}`
  }
  if (plot.kind === 'precious' && plot.qty > 0) return `珍贵 +${plot.qty}`
  if (plot.kind === 'probe') return '侦测 ×1'
  return '荒芜'
}

export function herbRivalClearText(name: string): string {
  const who = name.trim() || '对手'
  return `${who} 割走了`
}

/** 周围 8 格里有没有玩家正在割的地。 */
export function herbClearShouldAlert(plots: readonly HerbPlot[], plotIndex: number): boolean {
  return herbProbeCells(plotIndex).some((index) => index !== plotIndex && !!plots[index]?.workerId)
}

function note(text: string, kind: HerbPvpNotice['kind'], offline: boolean): void {
  if (offline) return
  notices.push({ text, kind })
}

function finite(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.floor(value)
}

function clampCount(value: unknown, fallback: number): number {
  return Math.max(0, finite(value, fallback))
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  if (value >= 1) return 0.999999
  return value
}

function nextHerbRoll(state: HerbPvpState): number {
  if (herbRollOverride) return clamp01(herbRollOverride())
  let seed = state.roll >>> 0
  if (seed === 0) seed = 1
  seed = (Math.imul(seed ^ (seed >>> 15), seed | 1) ^ (seed + Math.imul(seed ^ (seed >>> 7), seed | 61))) >>> 0
  state.roll = seed === 0 ? 1 : seed
  return state.roll / 4294967296
}

function intBetween(state: HerbPvpState, min: number, max: number): number {
  const span = Math.max(1, max - min + 1)
  return min + Math.min(span - 1, Math.floor(nextHerbRoll(state) * span))
}

/** 这一段想同时在线的人数，只在 5、6、7、8 里。 */
export function herbOnlineTargetOf(roll: number): number {
  const span = HERB_PVP_RIVAL_ONLINE_MAX - HERB_PVP_RIVAL_ONLINE_MIN + 1
  const r = !Number.isFinite(roll) || roll <= 0 ? 0 : roll >= 1 ? 0.999999 : roll
  return HERB_PVP_RIVAL_ONLINE_MIN + Math.min(span - 1, Math.floor(r * span))
}

/** 北京时间日期。没有夏令时，固定东八区。 */
export function beijingDayKey(epochMs: number): string {
  if (!Number.isFinite(epochMs)) return '1970-01-01'
  const shifted = new Date(epochMs + BEIJING_SHIFT_MS)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function beijingDayRemainS(epochMs: number): number {
  if (!Number.isFinite(epochMs)) return 0
  const shifted = epochMs + BEIJING_SHIFT_MS
  const day = 86400000
  const into = ((shifted % day) + day) % day
  return Math.max(0, Math.ceil((day - into) / 1000))
}

export function formatHerbDuration(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function nonNegSeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return value
}

function ceilCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.ceil(value - 1e-9)
}

/** 进度条填充。整数点之间用已累计秒和墙钟插值，满体力为 1。 */
export function herbStaminaFill(stamina: number, accS: number, extraS = 0): number {
  const points = Math.min(HERB_PVP_STAMINA_MAX, Math.max(0, Math.floor(Number.isFinite(stamina) ? stamina : 0)))
  if (points >= HERB_PVP_STAMINA_MAX) return 1
  const into = nonNegSeconds(accS) + nonNegSeconds(extraS)
  const frac = Math.min(1, into / HERB_PVP_STAMINA_REGEN_S)
  return (points + frac) / HERB_PVP_STAMINA_MAX
}

/** 点开体力条时的一句。满了写「已满」；否则是距下一点的分秒，以及距回满的小时和分。 */
export function herbStaminaBubbleText(stamina: number, accS: number, extraS = 0): string {
  const points = Math.min(HERB_PVP_STAMINA_MAX, Math.max(0, Math.floor(Number.isFinite(stamina) ? stamina : 0)))
  if (points >= HERB_PVP_STAMINA_MAX) return '已满'
  const into = nonNegSeconds(accS) + nonNegSeconds(extraS)
  const nextS = ceilCount(HERB_PVP_STAMINA_REGEN_S - into)
  const fullS = Math.max(0, (HERB_PVP_STAMINA_MAX - points) * HERB_PVP_STAMINA_REGEN_S - into)
  const fullMin = ceilCount(fullS / 60)
  const nextM = Math.floor(nextS / 60)
  const nextRem = nextS % 60
  const fullH = Math.floor(fullMin / 60)
  const fullRem = fullMin % 60
  return `${nextM} 分 ${nextRem} 秒后 +1、${fullH} 小时 ${fullRem} 分后回满`
}

/** 0～1 的一掷落到地块种类。侦测占最后 10%，不再分格数。 */
export function classifyHerbRoll(roll: number): { kind: HerbPlotKind } {
  const r = clamp01(roll)
  const band = Math.min(999, Math.floor(r * 1000 + 1e-9))
  const barren = Math.round(HERB_PVP_BARREN_P * 1000)
  const common = barren + Math.round(HERB_PVP_COMMON_P * 1000)
  const precious = common + Math.round(HERB_PVP_PRECIOUS_P * 1000)
  if (band < barren) return { kind: 'barren' }
  if (band < common) return { kind: 'common' }
  if (band < precious) return { kind: 'precious' }
  return { kind: 'probe' }
}

export function herbPreciousOf(roll: number): { tier: 'low' | 'mid' | 'high'; score: number } {
  const r = clamp01(roll)
  if (r < HERB_PVP_PRECIOUS_LOW_P) return { tier: 'low', score: HERB_PVP_PRECIOUS_LOW_SCORE }
  if (r < HERB_PVP_PRECIOUS_LOW_P + HERB_PVP_PRECIOUS_MID_P) return { tier: 'mid', score: HERB_PVP_PRECIOUS_MID_SCORE }
  return { tier: 'high', score: HERB_PVP_PRECIOUS_HIGH_SCORE }
}

export function herbCommonQty(roll: number): number {
  const span = HERB_PVP_COMMON_QTY_MAX - HERB_PVP_COMMON_QTY_MIN + 1
  return HERB_PVP_COMMON_QTY_MIN + Math.min(span - 1, Math.floor(clamp01(roll) * span))
}

/** 工坊采药掉落表里的产物。现表草和香料从 1 级就在，没有再按站等级拆档。 */
export function unlockedHerbalismProducts(save: Save): { itemId: ItemId; weight: number }[] {
  const level = Math.max(1, Math.floor(save.stations?.herbalism?.stationLevel ?? 1))
  const rows = HERBALISM_DROP_TABLE.filter((row) => row.weight > 0 && level >= 1)
  if (!rows.length) return [{ itemId: 'herb', weight: 1 }]
  return rows.map((row) => ({ itemId: row.itemId, weight: row.weight }))
}

function pickProduct(products: { itemId: ItemId; weight: number }[], roll: number): ItemId {
  const total = products.reduce((sum, row) => sum + row.weight, 0)
  let cursor = clamp01(roll) * total
  for (const row of products) {
    cursor -= row.weight
    if (cursor < 0) return row.itemId
  }
  return products[products.length - 1]?.itemId ?? 'herb'
}

export function herbRankReward(rank: number): HerbRankReward {
  const safe = Math.min(HERB_PVP_RIVAL_COUNT + 1, Math.max(1, Math.floor(rank)))
  for (const row of HERB_PVP_RANK_REWARDS) {
    if (safe <= row.maxRank) return row
  }
  return HERB_PVP_RANK_REWARDS[HERB_PVP_RANK_REWARDS.length - 1]!
}

export function herbRewardLine(rank: number, save?: Save): string {
  const reward = herbRankReward(rank)
  const sandGold = applyHerbDayVault(reward.sandGold, save)
  const jewel = applyHerbDayVault(reward.jewel, save)
  const jade = applyHerbDayVault(reward.jade, save)
  const parts = [`砂金 ${sandGold}`, `珠宝 ${jewel}`, `荣誉徽记 ${jade}`]
  if (reward.probes > 0) parts.push(`侦测 ×${reward.probes}`)
  const diamonds = pvpRankDiamonds(rank)
  if (diamonds > 0) parts.push(`钻石 ${diamonds}`)
  return `第${rank}名：${parts.join('、')}`
}

/** 以选中格为中心的 3×3。超出地图的格子丢掉。 */
export function herbProbeCells(anchor: number): number[] {
  const index = Math.max(0, Math.min(HERB_PVP_PLOT_COUNT - 1, Math.floor(anchor)))
  const x = index % HERB_PVP_MAP_SIZE
  const y = Math.floor(index / HERB_PVP_MAP_SIZE)
  const cells: number[] = []
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= HERB_PVP_MAP_SIZE || ny >= HERB_PVP_MAP_SIZE) continue
      cells.push(ny * HERB_PVP_MAP_SIZE + nx)
    }
  }
  return cells
}

/** 没揭开也显示。揭开后是荒芜，或已经割完，不再显示。 */
export function herbPlotShowsWeakness(plot: HerbPlot): boolean {
  if (plot.cleared) return false
  if (plot.revealed && plot.kind === 'barren') return false
  return isCombatAttrId(plot.weakness)
}

export function herbWeedSeconds(
  matches: boolean,
  worker?: Pick<Worker, 'race' | 'qualityTier'>,
): number {
  return applyRaceTalentReduction(
    matches ? HERB_PVP_WEED_FAST_S : HERB_PVP_WEED_S,
    herbWeedTimeCut(worker),
  )
}

export function herbWeedCost(
  matches: boolean,
  worker?: Pick<Worker, 'race' | 'qualityTier'>,
): number {
  return applyRaceTalentReduction(
    matches ? HERB_PVP_WEED_FAST_COST : HERB_PVP_WEED_COST,
    herbStaminaCut(worker),
  )
}

/** 和矿洞同一条判定：属性命中这块地的弱点即克制。多条也只算克制，不再加快。 */
export function herbWorkerCounters(
  attrs: readonly CombatAttrId[] | undefined,
  weakness: CombatAttrId | undefined,
): boolean {
  if (!isCombatAttrId(weakness)) return false
  return workerMatchesWeakness(attrs, [weakness])
}

/**
 * 继承进度：已完成比例留下，再用接手者的总时长算剩余。
 * 例如 3 分钟已割 90 秒（一半），接手的人克制、总时长 2 分钟，进度变成 60 秒，还剩 60 秒。
 */
export function inheritHerbProgress(progressS: number, fromS: number, toS: number): number {
  const from = fromS > 0 ? fromS : HERB_PVP_WEED_S
  const to = toS > 0 ? toS : HERB_PVP_WEED_S
  const done = Math.min(from, Math.max(0, progressS))
  return (done / from) * to
}

/** 这一轮的总秒数。还没派人、或旧数据缺字段时，按不克制的 3 分钟。 */
export function herbPlotPace(plot: HerbPlot): number {
  return plot.durationS > 0 ? plot.durationS : HERB_PVP_WEED_S
}

export function herbCounterMark(
  attrs: readonly CombatAttrId[] | undefined,
  weakness: CombatAttrId | undefined,
): '克制' | null {
  return herbWorkerCounters(attrs, weakness) ? '克制' : null
}

/** 克制的排前面，其余保持原顺序。 */
export function orderHerbPick<T extends { combatAttrs?: readonly CombatAttrId[] }>(
  workers: readonly T[],
  weakness: CombatAttrId | undefined,
): T[] {
  return workers
    .map((worker, index) => ({ worker, index, hit: herbWorkerCounters(worker.combatAttrs, weakness) ? 0 : 1 }))
    .sort((a, b) => a.hit - b.hit || a.index - b.index)
    .map((row) => row.worker)
}

export function herbPlotLabel(plot: HerbPlot): string {
  let base = '杂草'
  if (plot.cleared) base = '已除'
  else if (!plot.revealed) base = '杂草'
  else if (plot.kind === 'barren') base = '荒芜'
  else if (plot.kind === 'common') {
    const label = plot.payload in ITEM_DEF ? ITEM_DEF[plot.payload as ItemId].label : '草药'
    base = `${label} ×${plot.qty}`
  } else if (plot.kind === 'precious') {
    const name = plot.payload === 'high' ? '高档' : plot.payload === 'mid' ? '中档' : '低档'
    base = `${name} ${plot.qty}`
  } else base = '侦测'
  if (!herbPlotShowsWeakness(plot)) return base
  return `${base} · 弱点${COMBAT_ATTR_LABEL[plot.weakness]}`
}

export function herbPlotShort(plot: HerbPlot): string {
  if (plot.cleared) return '·'
  if (!plot.revealed) return '杂'
  if (plot.kind === 'barren') return '荒'
  if (plot.kind === 'common') return plot.payload === 'spice' ? `香${plot.qty}` : `草${plot.qty}`
  if (plot.kind === 'precious') return String(plot.qty)
  return '探'
}

function blankPlot(index: number, kind: HerbPlotKind, payload: string, qty: number, weakness: CombatAttrId): HerbPlot {
  return {
    index,
    kind,
    payload,
    qty,
    revealed: false,
    cleared: false,
    weeder: null,
    markedRivalId: null,
    workerId: null,
    progressS: 0,
    weakness,
    durationS: 0,
  }
}

function rollOnePlot(state: HerbPvpState, index: number, products: { itemId: ItemId; weight: number }[]): HerbPlot {
  const weakness = rollCombatWeakness(nextHerbRoll(state))
  const classified = classifyHerbRoll(nextHerbRoll(state))
  if (classified.kind === 'barren') return blankPlot(index, 'barren', '', 0, weakness)
  if (classified.kind === 'common') {
    return blankPlot(index, 'common', pickProduct(products, nextHerbRoll(state)), herbCommonQty(nextHerbRoll(state)), weakness)
  }
  if (classified.kind === 'precious') {
    const precious = herbPreciousOf(nextHerbRoll(state))
    return blankPlot(index, 'precious', precious.tier, precious.score, weakness)
  }
  return blankPlot(index, 'probe', '', 1, weakness)
}

function ensureRivalAttrs(state: HerbPvpState, rival: HerbRival): void {
  const tier = Math.min(10, Math.max(1, Math.floor(finite(rival.qualityTier, 1)))) as QualityTier
  const slots = combatAttrSlotCount(tier)
  const have = uniqueCombatAttrs(rival.combatAttrs)
  if (have.length >= slots) {
    rival.combatAttrs = have.slice(0, slots)
    return
  }
  rival.combatAttrs = [...have, ...pickDistinctAttrs(slots - have.length, () => nextHerbRoll(state), have)]
}

function releasePlot(plot: HerbPlot): void {
  plot.weeder = null
  plot.workerId = null
  plot.progressS = 0
  plot.durationS = 0
}

function rollPlots(save: Save, state: HerbPvpState): HerbPlot[] {
  const products = unlockedHerbalismProducts(save)
  const plots: HerbPlot[] = []
  for (let index = 0; index < HERB_PVP_PLOT_COUNT; index += 1) plots.push(rollOnePlot(state, index, products))
  return plots
}

function rivalWorker(save: Save, rival: HerbRival): Worker {
  const tier = Math.min(10, Math.max(1, Math.floor(rival.qualityTier))) as QualityTier
  return {
    id: rival.id,
    qualityTier: tier,
    assignment: null,
    foodSlot: null,
    hp: 1,
    hpMax: 1,
    level: Math.max(1, Math.floor(save.knightLevel) || 1),
    xp: 0,
    combatAttrs: [],
    fatigueDebt: 0,
    isNew: false,
  }
}

function refreshRivalCombat(save: Save, rival: HerbRival): void {
  const stats = workerLiveStats(rivalWorker(save, rival), save)
  rival.hpMax = Math.max(1, stats.hp)
  rival.hp = rival.hpMax
  rival.atk = Math.max(1, stats.atk)
}

function createRivals(save: Save, state: HerbPvpState): HerbRival[] {
  const taken = new Set<string>()
  const rivals: HerbRival[] = []
  for (let i = 0; i < HERB_PVP_RIVAL_COUNT; i += 1) {
    const name = pickSnapshotPlayerName(nextHerbRoll(state), taken)
    taken.add(name)
    const rival: HerbRival = {
      id: `herb-rival-${i}`,
      name,
      avatarId: pickMineAvatarId(nextHerbRoll(state)),
      qualityTier: 1 + (i % 5),
      score: 0,
      hp: 1,
      hpMax: 1,
      atk: 1,
      nextOnlineAtS: save.elapsedS + Math.floor(nextHerbRoll(state) * (HERB_PVP_RIVAL_REST_MAX_S + 1)),
      onlineUntilS: null,
      plotCap: 0,
      combatAttrs: [],
    }
    ensureRivalAttrs(state, rival)
    refreshRivalCombat(save, rival)
    rivals.push(rival)
  }
  return rivals
}

export function createHerbPvp(save: Save, now = Date.now()): HerbPvpState {
  const state: HerbPvpState = {
    roll: 1,
    dayKey: beijingDayKey(now),
    plots: [],
    rivals: [],
    stamina: HERB_PVP_STAMINA_MAX,
    staminaAccS: 0,
    staminaRev: HERB_PVP_STAMINA_REV,
    probes: HERB_PVP_START_PROBES,
    probeRev: HERB_PVP_PROBE_REV,
    playerScore: 0,
    onlineTarget: HERB_PVP_RIVAL_ONLINE_MIN,
    targetUntilS: save.elapsedS + HERB_PVP_TARGET_REROLL_S,
    lastRewardText: '',
    offline: null,
  }
  state.onlineTarget = herbOnlineTargetOf(nextHerbRoll(state))
  state.rivals = createRivals(save, state)
  state.plots = rollPlots(save, state)
  fillHerbRivalOnline(save, state)
  return state
}

function isPlotKind(value: unknown): value is HerbPlotKind {
  return value === 'barren' || value === 'common' || value === 'precious' || value === 'probe'
}

/**
 * 旧档体力 ×10。已走过的秒按新间隔折成整点，余数接着计。
 * 旧 30 分钟回 1 点，新 3 分钟回 1 点，一点旧体力又等于 10 点新体力，所以墙钟进度不丢。
 */
function migrateHerbStamina(state: HerbPvpState): void {
  if (finite(state.staminaRev, 0) >= HERB_PVP_STAMINA_REV) return
  const legacy = Math.min(HERB_PVP_STAMINA_LEGACY_MAX, clampCount(state.stamina, HERB_PVP_STAMINA_LEGACY_MAX))
  const acc = Math.min(HERB_PVP_STAMINA_LEGACY_REGEN_S, clampCount(state.staminaAccS, 0))
  const scaled = legacy * HERB_PVP_STAMINA_LEGACY_SCALE + Math.floor(acc / HERB_PVP_STAMINA_REGEN_S)
  state.stamina = Math.min(HERB_PVP_STAMINA_MAX, scaled)
  state.staminaAccS = state.stamina >= HERB_PVP_STAMINA_MAX ? 0 : acc % HERB_PVP_STAMINA_REGEN_S
  state.staminaRev = HERB_PVP_STAMINA_REV
}

type LegacyProbeState = HerbPvpState & {
  probe1?: unknown
  probe2?: unknown
  probe4?: unknown
}

/** 旧的三种侦测直接丢掉，个数定为开局的 3 个。已经迁过的不再改。 */
function migrateHerbProbes(state: HerbPvpState): void {
  const raw = state as LegacyProbeState
  delete raw.probe1
  delete raw.probe2
  delete raw.probe4
  if (finite(raw.probeRev, 0) >= HERB_PVP_PROBE_REV) {
    state.probes = clampCount(raw.probes, 0)
    state.probeRev = HERB_PVP_PROBE_REV
    return
  }
  state.probes = HERB_PVP_START_PROBES
  state.probeRev = HERB_PVP_PROBE_REV
}

function tidyState(save: Save, state: HerbPvpState, now: number): void {
  state.roll = finite(state.roll, 1) || 1
  if (typeof state.dayKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.dayKey)) state.dayKey = beijingDayKey(now)
  state.staminaRev = HERB_PVP_STAMINA_REV
  migrateHerbProbes(state)
  state.stamina = Math.min(HERB_PVP_STAMINA_MAX, clampCount(state.stamina, HERB_PVP_STAMINA_MAX))
  state.staminaAccS = Math.min(HERB_PVP_STAMINA_REGEN_S, clampCount(state.staminaAccS, 0))
  if (state.stamina >= HERB_PVP_STAMINA_MAX) state.staminaAccS = 0
  state.playerScore = clampCount(state.playerScore, 0)
  state.onlineTarget = clampOnlineTarget(state.onlineTarget)
  state.targetUntilS = Math.max(0, finite(state.targetUntilS, save.elapsedS))
  state.lastRewardText = typeof state.lastRewardText === 'string' ? state.lastRewardText : ''
  state.offline = null
  const rivalIds = new Set(state.rivals.map((rival) => rival.id))
  const workerIds = new Set(save.workers.map((worker) => worker.id))
  const seenWorkers = new Set<string>()
  let playerPlots = 0
  for (const plot of state.plots) {
    plot.revealed = plot.revealed === true
    plot.cleared = plot.cleared === true
    plot.qty = clampCount(plot.qty, 0)
    plot.payload = typeof plot.payload === 'string' ? plot.payload : ''
    plot.progressS = Math.max(0, finite(plot.progressS, 0))
    if (!isCombatAttrId(plot.weakness)) plot.weakness = rollCombatWeakness(nextHerbRoll(state))
    plot.markedRivalId = typeof plot.markedRivalId === 'string' ? plot.markedRivalId : null
    if (plot.cleared) {
      plot.weeder = null
      plot.workerId = null
      plot.markedRivalId = null
      plot.progressS = 0
      plot.durationS = 0
      continue
    }
    plot.weeder = typeof plot.weeder === 'string' && rivalIds.has(plot.weeder) ? plot.weeder : null
    const workerId = typeof plot.workerId === 'string' ? plot.workerId : ''
    if (!workerId || !workerIds.has(workerId) || seenWorkers.has(workerId) || playerPlots >= HERB_PVP_PLAYER_CAP) {
      plot.workerId = null
    } else {
      plot.workerId = workerId
      plot.weeder = null
      seenWorkers.add(workerId)
      playerPlots += 1
    }
    if (!plot.workerId && !plot.weeder) {
      plot.progressS = 0
      plot.durationS = 0
    } else if (!(typeof plot.durationS === 'number' && Number.isFinite(plot.durationS) && plot.durationS > 0)) {
      plot.durationS = HERB_PVP_WEED_S
      plot.progressS = Math.min(plot.progressS, HERB_PVP_WEED_S)
    }
  }
  for (const rival of state.rivals) {
    if (typeof rival.avatarId !== 'string' || !rival.avatarId) rival.avatarId = 'helm'
    if (typeof rival.name !== 'string' || !rival.name) rival.name = '割草人'
    rival.score = clampCount(rival.score, 0)
    rival.qualityTier = Math.min(10, Math.max(1, finite(rival.qualityTier, 1)))
    rival.hpMax = Math.max(1, finite(rival.hpMax, 1))
    rival.hp = Math.min(rival.hpMax, Math.max(0, finite(rival.hp, rival.hpMax)))
    rival.atk = Math.max(1, finite(rival.atk, 1))
    rival.nextOnlineAtS = Math.max(0, finite(rival.nextOnlineAtS, 0))
    rival.onlineUntilS =
      typeof rival.onlineUntilS === 'number' && Number.isFinite(rival.onlineUntilS) ? rival.onlineUntilS : null
    rival.plotCap = Math.min(HERB_PVP_RIVAL_PLOTS_MAX + 1, clampCount(rival.plotCap, 0))
    ensureRivalAttrs(state, rival)
  }
  for (const plot of state.plots) {
    if (!plot.markedRivalId) continue
    const rival = state.rivals.find((row) => row.id === plot.markedRivalId)
    if (!rival || rival.hp <= 0 || plot.weeder !== rival.id) plot.markedRivalId = null
  }
}

/** 这块地上还在除草的已标记对手。人不在、已死或地已除则没有。 */
export function herbPlotSpot(save: Save, plot: HerbPlot): HerbPlotSpot | null {
  const id = plot.markedRivalId
  if (!id || plot.cleared || plot.weeder !== id) return null
  const rival = save.herbPvp?.rivals?.find((row) => row.id === id)
  if (!rival || rival.hp <= 0) return null
  return {
    rivalId: rival.id,
    name: rival.name,
    avatarId: rival.avatarId,
    hp: rival.hp,
    hpMax: rival.hpMax,
  }
}

function clearRivalMarks(state: HerbPvpState, rivalId: string): void {
  for (const plot of state.plots) {
    if (plot.markedRivalId === rivalId) plot.markedRivalId = null
  }
}

export function hydrateHerbPvp(save: Save, now = save.lastTick || Date.now()): void {
  const raw = save.herbPvp as HerbPvpState | undefined
  const plotsOk = Array.isArray(raw?.plots) && raw.plots.length === HERB_PVP_PLOT_COUNT
  const rivalsOk = Array.isArray(raw?.rivals) && raw.rivals.length === HERB_PVP_RIVAL_COUNT
  if (!raw || !plotsOk || !rivalsOk || raw.plots.some((plot, index) => !plot || plot.index !== index || !isPlotKind(plot.kind))) {
    save.herbPvp = createHerbPvp(save, Date.now())
    return
  }
  if (raw.rivals.some((rival, index) => !rival || rival.id !== `herb-rival-${index}`)) {
    save.herbPvp = createHerbPvp(save, Date.now())
    return
  }
  migrateHerbStamina(raw)
  tidyState(save, raw, now)
  save.herbPvp = raw
}

export function grantHerbProbes(save: Save, qty: number): void {
  const gain = Math.floor(qty)
  if (gain <= 0) return
  const state = ensureHerbPvp(save)
  state.probes += gain
}

function ensureHerbPvp(save: Save, now = Date.now()): HerbPvpState {
  if (!save.herbPvp || save.herbPvp.plots?.length !== HERB_PVP_PLOT_COUNT || save.herbPvp.rivals?.length !== HERB_PVP_RIVAL_COUNT) {
    hydrateHerbPvp(save, now)
  }
  return save.herbPvp
}

function playerNameOf(save: Save): string {
  return playerDisplayName(save.playerName)
}

export function herbLeaderboard(save: Save): HerbRankRow[] {
  const state = ensureHerbPvp(save)
  const rows: HerbRankRow[] = [
    {
      id: 'player',
      name: playerNameOf(save),
      avatarId: typeof save.playerAvatarId === 'string' ? save.playerAvatarId : 'helm',
      score: state.playerScore,
      rank: 0,
      self: true,
    },
  ]
  for (const rival of state.rivals) {
    rows.push({
      id: rival.id,
      name: rival.name,
      avatarId: rival.avatarId,
      score: rival.score,
      rank: 0,
      self: false,
    })
  }
  rows.sort((a, b) => b.score - a.score || Number(b.self) - Number(a.self) || (a.id < b.id ? -1 : 1))
  rows.forEach((row, index) => {
    row.rank = index + 1
  })
  return rows
}

export function herbPlayerRank(save: Save): number {
  return herbLeaderboard(save).find((row) => row.self)?.rank ?? HERB_PVP_RIVAL_COUNT + 1
}

export function herbHud(save: Save, now = Date.now()) {
  const state = ensureHerbPvp(save, now)
  return {
    stamina: state.stamina,
    staminaMax: HERB_PVP_STAMINA_MAX,
    staminaNextS: state.stamina >= HERB_PVP_STAMINA_MAX ? 0 : HERB_PVP_STAMINA_REGEN_S - state.staminaAccS,
    rank: herbPlayerRank(save),
    score: state.playerScore,
    dayRemainS: beijingDayRemainS(now),
    probes: state.probes,
    lastRewardText: state.lastRewardText,
    playerPlots: state.plots.filter((plot) => plot.workerId).length,
  }
}

function rememberHarvest(state: HerbPvpState, itemId: string, qty: number): void {
  const noteBag = state.offline
  if (!noteBag || qty <= 0) return
  noteBag.harvest[itemId] = (noteBag.harvest[itemId] ?? 0) + qty
}

function grantPlayerLoot(save: Save, plot: HerbPlot, offline: boolean): void {
  const state = save.herbPvp
  state.dayCleared = Math.max(0, Math.floor(state.dayCleared ?? 0)) + 1
  if (plot.kind === 'common' && plot.payload in ITEM_DEF && plot.qty > 0) {
    const itemId = plot.payload as ItemId
    addToBank(save, itemId, plot.qty)
    rememberHarvest(state, itemId, plot.qty)
    note(`获得 ${ITEM_DEF[itemId].label} ×${plot.qty}`, 'ok', offline)
    return
  }
  if (plot.kind === 'precious' && plot.qty > 0) {
    state.playerScore += plot.qty
    noteHerbPrecious(save, plot.qty)
    if (offline && state.offline) state.offline.score += plot.qty
    note(`珍贵草药 +${plot.qty}`, 'ok', offline)
    return
  }
  if (plot.kind === 'probe') {
    state.probes += 1
    if (offline && state.offline) state.offline.probes += 1
    note('获得侦测 ×1', 'ok', offline)
    return
  }
  note('这块地下是荒芜', 'ok', offline)
}

function sendHerbWorkerHome(save: Save, worker: Worker): void {
  const now = save.lastTick || Date.now()
  if (worker.hp <= 0) {
    worker.hp = 0
    applyDownedReturn(save, worker.id, 0, now)
    return
  }
  offerRestFood(save, worker.id, now)
}

function pushClearEvent(save: Save, plot: HerbPlot, snapshot: Pick<HerbPlot, 'kind' | 'payload' | 'qty'>, rivalId: string | null, offline: boolean): void {
  if (offline) return
  if (rivalId) {
    const rival = save.herbPvp.rivals.find((row) => row.id === rivalId)
    clearEvents.push({
      plotIndex: plot.index,
      tone: 'rival',
      text: herbRivalClearText(rival?.name ?? ''),
      alert: herbClearShouldAlert(save.herbPvp.plots, plot.index),
    })
    return
  }
  clearEvents.push({
    plotIndex: plot.index,
    tone: 'self',
    text: herbClearText(snapshot),
    alert: false,
  })
}

function finishPlot(save: Save, plot: HerbPlot, offline: boolean): void {
  const workerId = plot.workerId
  const rivalId = plot.weeder
  const snapshot = { kind: plot.kind, payload: plot.payload, qty: plot.qty }
  plot.cleared = true
  plot.weeder = null
  plot.markedRivalId = null
  plot.workerId = null
  plot.progressS = 0
  plot.durationS = 0
  if (workerId) {
    grantPlayerLoot(save, { ...plot, ...snapshot }, offline)
    const worker = save.workers.find((row) => row.id === workerId)
    if (worker) sendHerbWorkerHome(save, worker)
    pushClearEvent(save, plot, snapshot, null, offline)
    return
  }
  if (rivalId && snapshot.kind === 'precious' && snapshot.qty > 0) {
    const rival = save.herbPvp.rivals.find((row) => row.id === rivalId)
    if (rival) rival.score += snapshot.qty
  }
  if (rivalId) pushClearEvent(save, plot, snapshot, rivalId, offline)
}

function maybeRefreshMap(save: Save): void {
  const state = save.herbPvp
  if (!state.plots.every((plot) => plot.cleared)) return
  state.plots = rollPlots(save, state)
}

/** 一击伤害。割草不带符文、不打弱点，用战斗里同一套基础伤害。 */
export function herbStrikeDamage(atk: number): number {
  return scaledAttackDamage(atk, 1)
}

function exchangeBlow(
  attackerHp: number,
  attackerAtk: number,
  defenderHp: number,
  defenderAtk: number,
  defenderTakenCut?: (damage: number) => number,
): { attackerHp: number; defenderHp: number; took: boolean } {
  const hitDefender = defenderTakenCut ? defenderTakenCut(herbStrikeDamage(attackerAtk)) : herbStrikeDamage(attackerAtk)
  const nextDefender = Math.max(0, defenderHp - hitDefender)
  if (nextDefender <= 0) return { attackerHp, defenderHp: 0, took: true }
  const nextAttacker = Math.max(0, attackerHp - herbStrikeDamage(defenderAtk))
  return { attackerHp: nextAttacker, defenderHp: nextDefender, took: false }
}

function knockOutRival(state: HerbPvpState, rival: HerbRival, elapsed: number): void {
  for (const plot of state.plots) {
    if (plot.weeder !== rival.id) continue
    releasePlot(plot)
  }
  clearRivalMarks(state, rival.id)
  rival.hp = 0
  rival.onlineUntilS = null
  rival.plotCap = 0
  rival.nextOnlineAtS = elapsed + HERB_PVP_RIVAL_REST_MIN_S
}

function clashFighter(
  name: string,
  avatarId: string,
  classId: string,
  hpMax: number,
  hpStart: number,
  hpEnd: number,
  face?: { race?: string; qualityTier?: number; workerId?: string },
): HerbClashFighter {
  return {
    name,
    avatarId,
    classId,
    hpMax: Math.max(1, hpMax),
    hpStart: Math.max(0, hpStart),
    hpEnd: Math.max(0, hpEnd),
    race: face?.race,
    qualityTier: face?.qualityTier,
    workerId: face?.workerId,
  }
}

function pushClash(event: HerbClashEvent, offline: boolean): void {
  if (offline) return
  clashEvents.push(event)
}

function playerHitsRival(save: Save, plot: HerbPlot, worker: Worker, rival: HerbRival): ActionResult {
  const stats = workerLiveStats(worker, save)
  const playerHpStart = Math.max(0, worker.hp)
  const rivalHpStart = Math.max(0, rival.hp)
  const playerAtk = Math.max(1, stats.atk)
  const rivalAtk = Math.max(1, rival.atk)
  const blow = exchangeBlow(playerHpStart, playerAtk, rivalHpStart, rivalAtk)
  worker.hp = blow.took
    ? blow.attackerHp
    : Math.max(0, playerHpStart - applyHerbCrashTaken(herbStrikeDamage(rivalAtk), worker))
  rival.hp = blow.defenderHp
  pushClash(
    {
      plotIndex: plot.index,
      attacker: 'player',
      player: clashFighter(worker.name ?? '苦工', '', worker.race ?? '', worker.hpMax, playerHpStart, worker.hp, {
        race: worker.race,
        qualityTier: worker.qualityTier,
        workerId: worker.id,
      }),
      rival: clashFighter(rival.name, rival.avatarId, '', rival.hpMax, rivalHpStart, blow.defenderHp),
      playerDamage: Math.min(herbStrikeDamage(playerAtk), rivalHpStart),
      rivalDamage: blow.took ? 0 : Math.min(applyHerbCrashTaken(herbStrikeDamage(rivalAtk), worker), playerHpStart),
      result: blow.took ? 'took' : 'lost',
    },
    false,
  )
  plot.markedRivalId = rival.id
  if (blow.took) {
    const matches = herbWorkerCounters(worker.combatAttrs, plot.weakness)
    const cost = herbWeedCost(matches, worker)
    const toS = herbWeedSeconds(matches, worker)
    const progress = inheritHerbProgress(plot.progressS, herbPlotPace(plot), toS)
    save.herbPvp.stamina -= cost
    plot.weeder = null
    plot.workerId = worker.id
    plot.durationS = toS
    plot.progressS = progress
    knockOutRival(save.herbPvp, rival, save.elapsedS)
    return { ok: true, message: `撞上${rival.name}，对方退走，接着除，花 ${cost} 体力` }
  }
  sendHerbWorkerHome(save, worker)
  if (worker.hp <= 0) return { ok: true, message: `被${rival.name}打倒，回营地，体力未扣` }
  return { ok: true, message: `没打退${rival.name}，苦工回来了，体力未扣` }
}

function rivalHitsPlayer(save: Save, plot: HerbPlot, rival: HerbRival, offline: boolean): void {
  const worker = plot.workerId ? save.workers.find((row) => row.id === plot.workerId) : undefined
  if (!worker) {
    plot.workerId = null
    return
  }
  const stats = workerLiveStats(worker, save)
  const playerHpStart = Math.max(0, worker.hp)
  const rivalHpStart = Math.max(0, rival.hp)
  const playerAtk = Math.max(1, stats.atk)
  const rivalAtk = Math.max(1, rival.atk)
  const blow = exchangeBlow(rivalHpStart, rivalAtk, playerHpStart, playerAtk, (damage) =>
    applyHerbCrashTaken(damage, worker),
  )
  rival.hp = blow.attackerHp
  worker.hp = blow.defenderHp
  pushClash(
    {
      plotIndex: plot.index,
      attacker: 'rival',
      player: clashFighter(worker.name ?? '苦工', '', worker.race ?? '', worker.hpMax, playerHpStart, blow.defenderHp, {
        race: worker.race,
        qualityTier: worker.qualityTier,
        workerId: worker.id,
      }),
      rival: clashFighter(rival.name, rival.avatarId, '', rival.hpMax, rivalHpStart, blow.attackerHp),
      playerDamage: blow.took ? 0 : Math.min(herbStrikeDamage(playerAtk), rivalHpStart),
      rivalDamage: Math.min(applyHerbCrashTaken(herbStrikeDamage(rivalAtk), worker), playerHpStart),
      result: blow.took ? 'lost' : blow.attackerHp <= 0 ? 'took' : 'held',
    },
    offline,
  )
  const bag = offline ? save.herbPvp.offline : null
  if (bag) bag.bumps += 1
  if (blow.took) {
    if (bag) bag.plotsLost += 1
    const matches = herbWorkerCounters(rival.combatAttrs, plot.weakness)
    const toS = herbWeedSeconds(matches)
    const progress = inheritHerbProgress(plot.progressS, herbPlotPace(plot), toS)
    plot.workerId = null
    plot.weeder = rival.id
    plot.durationS = toS
    plot.progressS = progress
    if (rival.onlineUntilS == null || save.elapsedS >= rival.onlineUntilS) {
      const remain = Math.max(1, Math.ceil(toS - progress))
      rival.onlineUntilS = save.elapsedS + remain
      rival.plotCap = Math.max(rival.plotCap, heldPlots(save.herbPvp, rival.id).length)
    }
    sendHerbWorkerHome(save, worker)
    note(`被${rival.name}撞飞，这块地让出去了`, 'err', offline)
    return
  }
  if (rival.hp <= 0) {
    knockOutRival(save.herbPvp, rival, save.elapsedS)
    note(`还手打倒了${rival.name}`, 'ok', offline)
    return
  }
  note(`被${rival.name}撞了一下，还在除`, 'err', offline)
}

export function applyHerbRivalBump(save: Save, plotIndex: number, rivalId: string, offline = false): ActionResult {
  const state = ensureHerbPvp(save)
  const plot = state.plots[plotIndex]
  const rival = state.rivals.find((row) => row.id === rivalId)
  if (!plot || plot.cleared || !plot.workerId) return { ok: false, reason: '这块没有在除草' }
  if (!rival) return { ok: false, reason: '没有这个对手' }
  rivalHitsPlayer(save, plot, rival, offline)
  return { ok: true }
}

function freePlots(state: HerbPvpState): HerbPlot[] {
  return state.plots.filter((plot) => !plot.cleared && !plot.weeder && !plot.workerId)
}

function claimPlots(state: HerbPvpState, rival: HerbRival, count: number): void {
  const free = freePlots(state)
  let left = count
  while (left > 0 && free.length) {
    const pick = Math.min(free.length - 1, Math.floor(nextHerbRoll(state) * free.length))
    const plot = free.splice(pick, 1)[0]
    if (!plot) break
    plot.weeder = rival.id
    plot.workerId = null
    plot.progressS = 0
    plot.durationS = herbWeedSeconds(herbWorkerCounters(rival.combatAttrs, plot.weakness))
    left -= 1
  }
}

function heldPlots(state: HerbPvpState, rivalId: string): HerbPlot[] {
  return state.plots.filter((plot) => plot.weeder === rivalId && !plot.cleared)
}

function endRivalSession(state: HerbPvpState, rival: HerbRival, elapsed: number): void {
  for (const plot of heldPlots(state, rival.id)) releasePlot(plot)
  clearRivalMarks(state, rival.id)
  rival.onlineUntilS = null
  rival.plotCap = 0
  rival.nextOnlineAtS = elapsed + intBetween(state, HERB_PVP_RIVAL_REST_MIN_S, HERB_PVP_RIVAL_REST_MAX_S)
}

function startRivalSession(save: Save, state: HerbPvpState, rival: HerbRival): void {
  refreshRivalCombat(save, rival)
  rival.onlineUntilS = save.elapsedS + intBetween(state, HERB_PVP_SESSION_MIN_S, HERB_PVP_SESSION_MAX_S)
  rival.plotCap = intBetween(state, HERB_PVP_RIVAL_PLOTS_MIN, HERB_PVP_RIVAL_PLOTS_MAX)
  claimPlots(state, rival, rival.plotCap)
}

function clampOnlineTarget(value: unknown): number {
  const n = Math.floor(finite(value, HERB_PVP_RIVAL_ONLINE_MIN))
  if (n < HERB_PVP_RIVAL_ONLINE_MIN) return HERB_PVP_RIVAL_ONLINE_MIN
  return Math.min(HERB_PVP_RIVAL_ONLINE_MAX, n)
}

/** 补到目标人数，但不超过 8。目标在 5～8 且还不满 5 人时，休息没结束也拉上来。 */
function fillHerbRivalOnline(save: Save, state: HerbPvpState): void {
  const stored = Math.max(0, Math.floor(finite(state.onlineTarget, 0)))
  const target = Math.min(HERB_PVP_RIVAL_ONLINE_MAX, stored)
  const enforceFloor = stored >= HERB_PVP_RIVAL_ONLINE_MIN
  const elapsed = save.elapsedS
  for (let n = 0; n < state.rivals.length; n += 1) {
    const online = state.rivals.filter((rival) => rival.onlineUntilS != null).length
    if (online >= target) return
    const offline = state.rivals.filter((rival) => rival.onlineUntilS == null)
    const ready = offline.filter((rival) => rival.nextOnlineAtS <= elapsed)
    let pool = ready
    if (!pool.length && enforceFloor && online < HERB_PVP_RIVAL_ONLINE_MIN) {
      pool = offline.slice().sort((a, b) => a.nextOnlineAtS - b.nextOnlineAtS).slice(0, 1)
    }
    if (!pool.length) return
    const rival = pool[Math.min(pool.length - 1, Math.floor(nextHerbRoll(state) * pool.length))]
    if (!rival) return
    startRivalSession(save, state, rival)
  }
}

function stepRivals(save: Save, state: HerbPvpState): void {
  const elapsed = save.elapsedS
  if (elapsed >= state.targetUntilS) {
    state.onlineTarget = herbOnlineTargetOf(nextHerbRoll(state))
    state.targetUntilS = elapsed + HERB_PVP_TARGET_REROLL_S
  }
  for (const rival of state.rivals) {
    if (rival.onlineUntilS == null) continue
    const held = heldPlots(state, rival.id)
    if (elapsed >= rival.onlineUntilS && held.length === 0) {
      endRivalSession(state, rival, elapsed)
      continue
    }
    if (elapsed < rival.onlineUntilS && held.length < rival.plotCap) claimPlots(state, rival, rival.plotCap - held.length)
  }
  fillHerbRivalOnline(save, state)
}

function maybeBump(save: Save, state: HerbPvpState, offline: boolean): void {
  const targets = state.plots.filter((plot) => plot.workerId && !plot.cleared)
  if (!targets.length) return
  const online = state.rivals.filter((rival) => rival.onlineUntilS != null && rival.hp > 0)
  if (!online.length) return
  if (!(nextHerbRoll(state) < 1 / HERB_PVP_BUMP_MEAN_S)) return
  const plot = targets[Math.min(targets.length - 1, Math.floor(nextHerbRoll(state) * targets.length))]
  const rival = online[Math.min(online.length - 1, Math.floor(nextHerbRoll(state) * online.length))]
  if (!plot || !rival) return
  rivalHitsPlayer(save, plot, rival, offline)
}

function regenStamina(state: HerbPvpState): void {
  if (state.stamina >= HERB_PVP_STAMINA_MAX) {
    state.stamina = HERB_PVP_STAMINA_MAX
    state.staminaAccS = 0
    return
  }
  state.staminaAccS += 1
  while (state.stamina < HERB_PVP_STAMINA_MAX && state.staminaAccS >= HERB_PVP_STAMINA_REGEN_S) {
    state.staminaAccS -= HERB_PVP_STAMINA_REGEN_S
    state.stamina += 1
  }
  if (state.stamina >= HERB_PVP_STAMINA_MAX) state.staminaAccS = 0
}

function rollDay(save: Save, now: number, offline: boolean): void {
  if (!Number.isFinite(now)) return
  const state = save.herbPvp
  const key = beijingDayKey(now)
  if (!state.dayKey) {
    state.dayKey = key
    return
  }
  if (key <= state.dayKey) return
  const rank = herbPlayerRank(save)
  if (state.playerScore > 0) {
    grantKnightXp(save, knightXpForRank(rank, HERB_PVP_RIVAL_COUNT + 1))
    noteHerbPayout(save)
  }
  const text = herbRewardLine(rank, save)
  const reward = herbRankReward(rank)
  addVault(save, 'sandGold', applyHerbDayVault(reward.sandGold, save))
  addVault(save, 'jewel', applyHerbDayVault(reward.jewel, save))
  addVault(save, 'jade', applyHerbDayVault(reward.jade, save))
  state.probes += reward.probes
  const diamonds = pvpRankDiamonds(rank)
  if (diamonds > 0) save.diamonds += diamonds
  state.playerScore = 0
  state.dayCleared = 0
  state.dayMilestonesClaimed = []
  for (const rival of state.rivals) rival.score = 0
  state.lastRewardText = text
  state.dayKey = key
  if (offline && state.offline) state.offline.rewards.push(text)
  else {
    pushMessage(save, { title: '割草结算', body: text, createdAt: now })
    note('割草日结，奖励已入账', 'ok', false)
  }
}

function stepPlots(save: Save, offline: boolean): void {
  const due = save.herbPvp.plots.filter((plot) => !plot.cleared && (!!plot.workerId || !!plot.weeder))
  for (const plot of due) plot.progressS += 1
  for (const plot of due) {
    if (plot.progressS >= herbPlotPace(plot)) finishPlot(save, plot, offline)
  }
  maybeRefreshMap(save)
}

/** 在线与离线每秒一次。`elapsedS` 由 applyTick 先加上。 */
export function stepHerbPvp(save: Save, now: number, opts?: { offline?: boolean }): void {
  const offline = opts?.offline === true
  const state = ensureHerbPvp(save, now)
  rollDay(save, now, offline)
  regenStamina(state)
  stepPlots(save, offline)
  stepRivals(save, state)
  maybeBump(save, state, offline)
}

export function startHerbWeed(save: Save, plotIndex: number, workerId: string): ActionResult {
  const state = ensureHerbPvp(save)
  const plot = state.plots[plotIndex]
  if (!plot || plot.index !== plotIndex) return { ok: false, reason: '没有这块地' }
  if (plot.cleared) return { ok: false, reason: '这块已经除过' }
  if (plot.workerId) return { ok: false, reason: '这块已经有人在除' }
  if (state.plots.filter((row) => row.workerId).length >= HERB_PVP_PLAYER_CAP) return { ok: false, reason: '最多同时除 3 块' }
  const worker = save.workers.find((row) => row.id === workerId)
  if (!worker) return { ok: false, reason: '没有这个苦工' }
  if (isWorkerInHerbPvp(save, workerId)) return { ok: false, reason: '正在割草' }
  const beastBusy = beastPvpBlockReason(save, workerId)
  if (beastBusy) return { ok: false, reason: beastBusy }
  if (worker.assignment) return { ok: false, reason: '不在营地' }
  if (isWorkerInCombat(save, workerId)) return { ok: false, reason: '正在战斗' }
  const mineBusy = treasureMineBlockReason(save, workerId)
  if (mineBusy) return { ok: false, reason: mineBusy }
  if (!isFullWorkshopHp(worker)) return { ok: false, reason: '满血才能上岗' }
  const matches = herbWorkerCounters(worker.combatAttrs, plot.weakness)
  const cost = herbWeedCost(matches, worker)
  if (state.stamina < cost) return { ok: false, reason: '体力不足' }
  const rival = plot.weeder ? state.rivals.find((row) => row.id === plot.weeder) : undefined
  if (rival) return playerHitsRival(save, plot, worker, rival)
  state.stamina -= cost
  plot.workerId = worker.id
  noteHerbAssign(save, matches)
  plot.weeder = null
  plot.progressS = 0
  plot.durationS = herbWeedSeconds(matches, worker)
  const name = worker.name ?? '苦工'
  return { ok: true, message: `${name} 开始除草，花 ${cost} 体力` }
}

export function useHerbProbe(save: Save, plotIndex: number): ActionResult {
  const state = ensureHerbPvp(save)
  const anchor = state.plots[plotIndex]
  if (!anchor || anchor.cleared) return { ok: false, reason: '只能对未除的地使用' }
  if (state.probes < 1) return { ok: false, reason: '没有侦测' }
  state.probes -= 1
  let opened = 0
  for (const index of herbProbeCells(plotIndex)) {
    const plot = state.plots[index]
    if (!plot || plot.cleared) continue
    plot.revealed = true
    if (plot.weeder) plot.markedRivalId = plot.weeder
    opened += 1
  }
  return { ok: true, message: opened > 1 ? `揭开 ${opened} 块地` : '揭开了这块地' }
}

export function beginHerbOfflineReport(save: Save): void {
  const state = ensureHerbPvp(save)
  const bag: HerbOfflineNote = {
    rankAtStart: herbPlayerRank(save),
    harvest: {},
    score: 0,
    probes: 0,
    bumps: 0,
    plotsLost: 0,
    rewards: [],
  }
  state.offline = bag
}

function harvestParts(noteBag: HerbOfflineNote): string[] {
  const parts: string[] = []
  for (const [itemId, qty] of Object.entries(noteBag.harvest)) {
    if (!qty) continue
    const label = itemId in ITEM_DEF ? ITEM_DEF[itemId as ItemId].label : itemId
    parts.push(`${label} ×${qty}`)
  }
  if (noteBag.score > 0) parts.push(`排行分 +${noteBag.score}`)
  if (noteBag.probes > 0) parts.push(`侦测 ×${noteBag.probes}`)
  return parts
}

export function finishHerbOfflineReport(save: Save): string | null {
  const state = save.herbPvp
  const noteBag = state?.offline
  if (!state || !noteBag) return null
  state.offline = null
  const rankNow = herbPlayerRank(save)
  const parts = harvestParts(noteBag)
  const quiet =
    parts.length === 0 &&
    noteBag.bumps <= 0 &&
    noteBag.rewards.length === 0 &&
    noteBag.rankAtStart === rankNow
  if (quiet) return null
  const bump =
    noteBag.bumps <= 0
      ? '被撞：没有'
      : noteBag.plotsLost > 0
        ? `被撞：${noteBag.bumps} 次，丢掉 ${noteBag.plotsLost} 块地`
        : `被撞：${noteBag.bumps} 次，地还在`
  const rank =
    noteBag.rankAtStart === rankNow
      ? `名次：仍是第 ${rankNow} 名`
      : `名次：第 ${noteBag.rankAtStart} 名 → 第 ${rankNow} 名`
  const reward = noteBag.rewards.length ? `昨日奖励：${noteBag.rewards.join('；')}` : '昨日奖励：没有'
  return [`除草收获：${parts.length ? parts.join('、') : '没有'}`, bump, rank, reward].join('\n')
}
