import { bankQty } from './bank'
import {
  ALCHEMY_POTION_UNLOCK,
  isRuneItemId,
  ITEM_DEF,
  normalizeAlchemyLevel,
  RUNE_DEF,
  RUNE_ITEM_IDS,
  STATION_DEF,
} from './tables'
import type { ActionResult, ItemId, PotionItemId, Save, StationId } from './types'

export const FOCUS_RECIPE_WEIGHT = 0.5

export type StationFocusOption = {
  itemId: ItemId
  label: string
  unlockLevel: number
  unlocked: boolean
  qty: number
  active: boolean
}

const ALCHEMY_FOCUS_SET = new Set<string>(ALCHEMY_POTION_UNLOCK.map((row) => row.id))

export function isFocusSupportedStation(stationId: StationId): stationId is 'alchemy' | 'inscription' {
  return stationId === 'alchemy' || stationId === 'inscription'
}

export function hydrateStationFocusItemId(stationId: StationId, raw: unknown): ItemId | null {
  if (typeof raw !== 'string' || !raw) return null
  if (stationId === 'alchemy') {
    return ALCHEMY_FOCUS_SET.has(raw) ? (raw as PotionItemId) : null
  }
  if (stationId === 'inscription') {
    return isRuneItemId(raw) ? raw : null
  }
  return null
}

/**
 * 专注配方抽选（只消耗 1 次 roll）：
 * - 未设专注、池子 <= 1 项或专注项不在当前候选池（如未解锁 / 铭刻缺晶付不起该档）：退回完全等概率均分；
 * - 专注项在池中且池长 >= 2：专注项独享 50% 权重（roll < 0.5），其余 N-1 项均分剩余 50%。
 */
export function pickFocusedFromPool<T>(
  pool: readonly T[],
  roll: number,
  focusId: string | null | undefined,
  getId: (item: T) => string,
): T | undefined {
  if (!pool.length) return undefined
  const t = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0
  if (pool.length === 1 || !focusId) {
    return pool[Math.min(pool.length - 1, Math.floor(t * pool.length))]
  }
  const focused = pool.find((item) => getId(item) === focusId)
  if (!focused) {
    return pool[Math.min(pool.length - 1, Math.floor(t * pool.length))]
  }
  if (t < FOCUS_RECIPE_WEIGHT) return focused
  const rest = pool.filter((item) => getId(item) !== focusId)
  if (!rest.length) return focused
  const sub = Math.min(0.999999, Math.max(0, (t - FOCUS_RECIPE_WEIGHT) / (1 - FOCUS_RECIPE_WEIGHT)))
  return rest[Math.min(rest.length - 1, Math.floor(sub * rest.length))]
}

export function stationFocusOptions(save: Save, stationId: StationId): StationFocusOption[] {
  if (stationId === 'alchemy') {
    const level = normalizeAlchemyLevel(save.stations?.alchemy?.stationLevel)
    const activeId = hydrateStationFocusItemId('alchemy', save.stations?.alchemy?.focusItemId)
    return ALCHEMY_POTION_UNLOCK.map((row) => ({
      itemId: row.id,
      label: ITEM_DEF[row.id].label,
      unlockLevel: row.level,
      unlocked: row.level <= level,
      qty: bankQty(save, row.id),
      active: activeId === row.id,
    }))
  }
  if (stationId === 'inscription') {
    const rawLv = save.stations?.inscription?.stationLevel
    const level = typeof rawLv === 'number' && Number.isFinite(rawLv) && rawLv >= 1 ? Math.floor(rawLv) : 1
    const activeId = hydrateStationFocusItemId('inscription', save.stations?.inscription?.focusItemId)
    return RUNE_ITEM_IDS.map((id) => ({
      itemId: id,
      label: RUNE_DEF[id].label,
      unlockLevel: RUNE_DEF[id].unlockLevel,
      unlocked: RUNE_DEF[id].unlockLevel <= level,
      qty: bankQty(save, id),
      active: activeId === id,
    }))
  }
  return []
}

export function selectStationFocus(
  save: Save,
  stationId: StationId,
  itemId: ItemId | null,
): ActionResult {
  if (!isFocusSupportedStation(stationId)) {
    return { ok: false, reason: '该站点不支持专注配方' }
  }
  const station = save.stations[stationId]
  if (!itemId || station.focusItemId === itemId) {
    station.focusItemId = null
    return { ok: true, message: `${STATION_DEF[stationId].label}恢复等概率随机产出` }
  }
  const options = stationFocusOptions(save, stationId)
  const hit = options.find((opt) => opt.itemId === itemId)
  if (!hit) return { ok: false, reason: '没有这个专注配方' }
  if (!hit.unlocked) {
    return { ok: false, reason: `需${STATION_DEF[stationId].label} Lv${hit.unlockLevel} 解锁` }
  }
  station.focusItemId = hit.itemId
  return { ok: true, message: `${STATION_DEF[stationId].label}专注：${hit.label}（50% 祈愿权重）` }
}
