import { addToBank, bankQty } from './bank'
import { hasEncounterMobilization } from './mobilizeQuery'
import { noteFeast, noteMarketDeal } from './mainlineStats'
import {
  combatReturnBlockReason,
  COMBAT_PARTY_MAX,
  canReinforceCombat,
  combatPartyBlockReason,
  combatStatus,
  fieldFighterCount,
  grantWorkerCombatXp,
  ensureCombatShield,
  hydrateCombatRoster,
  isCombatLost,
  isCombatWon,
  isEnemyCombat,
  isFighting,
  legacyMarchAsWin,
  openCombatMarch,
  queueCombatReinforcements,
  selectableCombatWorkers,
  type CombatLogSink,
} from './combat'
import { isEnemyTargetRuleId } from './combatTarget'
import { findCombatPartyWorker } from './combatAssist'
import { clearWorkersNew } from './recruit'
import { workerLootXp } from './workerLevel'
import { ensureEnemyIntel, isEnemyRank, pickEnemyWeaknesses, seedInitialRevealedWeaknesses } from './combatAttrs'
import { ensureBattlefieldAffix, hydrateDungeonFields, rollBattlefieldAffix } from './dungeon'
import { DUNGEON_AFFIX_FX, hasEncounterAffix, isDungeonAffixId } from './dungeonTables'
import {
  MAIN_CHAPTER_START,
  MAIN_LOOT_CLAIMS_GOAL,
  hasLiveChapterBoss,
  hydrateMainChapterFields,
  isChapterBoss,
  mainlineEnemyRank,
  normalizeMainChapter,
  normalizeMainLootClaims,
  shouldForceChapterBoss,
} from './mainChapter'
import { canAffordCosts, missingCostLabels, needHaveQty, takeCosts } from './costs'
import {
  exclusiveCurrencyPayout,
  readRewardDiamonds,
  REWARD_DIAMOND_CHANCE,
  rollCurrencyPayout,
  type CurrencyPayout,
} from './currencyReward'
import { applyMarketPayout } from './raceTalent'
import { normalizeRngState, roll01 } from './rng'
import { isStationUnlocked, STATION_UNLOCK_KNIGHT_MAX, unlockedStationIds } from './stationUnlock'
import {
  ANY_POTION_ITEM_ID,
  ANY_RUNE_ITEM_ID,
  ITEM_DEF,
  POTION_ITEM_IDS,
  unlockedPotionIds,
  RUNE_ITEM_IDS,
  STATION_TOOL_COUNT,
  bulkUnitGold,
  isAnyPotionNeed,
  isAnyRuneNeed,
  isPotionItemId,
  isRuneItemId,
  isStationToolId,
  isToolItemId,
  isWildcardNeedId,
  pawnUnitGold,
  stationRelatedItems,
  type IoRule,
} from './tables'
import {
  grantKnightXp,
  KNIGHT_XP_CHAPTER_BOSS_EXTRA,
  KNIGHT_XP_ENEMY,
  KNIGHT_XP_MARKET,
  KNIGHT_XP_MARKET_TIMED,
} from './knightLevel'
import { alchemyStationLevel, pickMainNeedPotion } from './potions'
import {
  TIMED_ORDER_EXPIRED_TIP,
  attachTimedMarketOrder,
  expireTimedMarketOrders,
  isTimedMarketOrder,
  isTimedOrderExpired,
  removeMarketEncounter,
  scaleCurrencyPayout,
  scaleNeedMap as scaleTimedNeedMap,
  timedRewardMul,
} from './marketTimed'
import {
  BATTLEFIELD_SLOT_MAX,
  MARKET_SLOT_MAX,
  battlefieldSlotCount,
  exploreCostMul,
  lootGoldMul,
  marketDiamondChance,
  marketSlotCount,
  tradeGoldMul,
} from './tech'
import type {
  ActionResult,
  ArtisanEncounter,
  BlackMerchantEncounter,
  BulkBuyEncounter,
  CombatAttrId,
  Encounter,
  EncounterKind,
  EncounterNeedMap,
  EncounterQuality,
  EnemyEncounter,
  ItemId,
  MerchantEncounter,
  StationId,
  MerchantKind,
  PasserbyEncounter,
  PawnEncounter,
  Save,
  TradeEncounter,
  Worker,
  WorkshopBuff,
} from './types'
import { consumeRunePicks, normalizeRunePicks, runePickBlockReason, type RunePickMap } from './runes'
import { appendMonsterNotes, settleMonsterSubmit, syncMonsterCodex } from './monsterCodex'

/** 混合生成默认格数（测试覆盖六种订单）。玩法板走 battlefield / market 各自上下限。 */
export const ENCOUNTER_SLOT_COUNT = 6

export const ENCOUNTER_BOARD_IDS = ['battlefield', 'market'] as const
export type EncounterBoardId = (typeof ENCOUNTER_BOARD_IDS)[number]

export function isEncounterBoardId(value: unknown): value is EncounterBoardId {
  return value === 'battlefield' || value === 'market'
}

export function isBattlefieldEncounter(enc: Encounter): enc is EnemyEncounter {
  return enc.kind === 'enemy'
}

export function isMarketEncounter(enc: Encounter): enc is TradeEncounter {
  return isTradeKind(enc.kind)
}

export function allEncounters(save: Pick<Save, 'encounters'> & { marketEncounters?: Encounter[] }): Encounter[] {
  return [...(save.encounters ?? []), ...(save.marketEncounters ?? [])]
}

export function encountersOf(save: Save, board: EncounterBoardId): Encounter[] {
  return board === 'market' ? save.marketEncounters ?? [] : save.encounters ?? []
}

/** 第 1 章第一次探索。之后每章 +`EXPLORE_COST_PER_CHAPTER`。 */
export const EXPLORE_COST_CHAPTER_BASE = 8
/** 章节之间的加价。第 1 章 8、第 2 章 12、第 3 章 16，依此类推。 */
export const EXPLORE_COST_PER_CHAPTER = 4
/** 同章内每成功探索一次加的金币，最多加 `EXPLORE_COST_ATTEMPT_CAP` 次。 */
export const EXPLORE_COST_ATTEMPT_STEP = 2
export const EXPLORE_COST_ATTEMPT_CAP = 4

/** 第 1 章同章阶梯：8、10、12、14、16。其它章以 exploreCost 为准。 */
export const EXPLORE_COST_TABLE: readonly number[] = Array.from(
  { length: EXPLORE_COST_ATTEMPT_CAP + 1 },
  (_, attempts) => EXPLORE_COST_CHAPTER_BASE + attempts * EXPLORE_COST_ATTEMPT_STEP,
)

export const ENCOUNTER_KIND_LABEL: Record<EncounterKind, string> = {
  enemy: '敌人',
  blackMerchant: '地精奸商',
  passerby: '路人',
  pawn: '地精当铺',
  artisan: '工匠委托',
  bulkBuy: '收购',
}

export const MERCHANT_KIND_LABEL: Record<MerchantKind, string> = {
  blackMerchant: ENCOUNTER_KIND_LABEL.blackMerchant,
  passerby: ENCOUNTER_KIND_LABEL.passerby,
  pawn: ENCOUNTER_KIND_LABEL.pawn,
}

export const QUALITY_IDS: readonly EncounterQuality[] = ['gray', 'green', 'blue', 'purple', 'orange']

export type QualityDef = {
  id: EncounterQuality
  label: string
  /** 相对绿档的需求倍率。 */
  demandMul: number
  /** 相对绿档的产出倍率。产出/需求随品质上升。 */
  outputMul: number
  /** 探索刷出权重。灰为 0，永不生成。 */
  weight: number
}

/**
 * 品质倍率。绿=基准 1.0。
 * 性价比 = outputMul / demandMul：灰 0.875 → 绿 1.00 → 蓝 1.12 → 紫 1.25 → 橙 1.364。
 */
export const QUALITY_TABLE: Readonly<Record<EncounterQuality, QualityDef>> = {
  gray: { id: 'gray', label: '灰', demandMul: 0.8, outputMul: 0.7, weight: 0 },
  green: { id: 'green', label: '绿', demandMul: 1, outputMul: 1, weight: 60 },
  blue: { id: 'blue', label: '蓝', demandMul: 1.25, outputMul: 1.4, weight: 25 },
  purple: { id: 'purple', label: '紫', demandMul: 1.6, outputMul: 2, weight: 10 },
  orange: { id: 'orange', label: '橙', demandMul: 2.2, outputMul: 3, weight: 5 },
}

export const QUALITY_LABEL: Record<EncounterQuality, string> = {
  gray: QUALITY_TABLE.gray.label,
  green: QUALITY_TABLE.green.label,
  blue: QUALITY_TABLE.blue.label,
  purple: QUALITY_TABLE.purple.label,
  orange: QUALITY_TABLE.orange.label,
}

/** 本章 Boss 品质下限：低于橙抬到橙，橙及以上按原表保留。 */
export const CHAPTER_BOSS_MIN_QUALITY: EncounterQuality = 'orange'

export function qualityRank(quality: EncounterQuality): number {
  const idx = QUALITY_IDS.indexOf(quality)
  return idx >= 0 ? idx : 0
}

export function clampChapterBossQuality(quality: EncounterQuality): EncounterQuality {
  return qualityRank(quality) < qualityRank(CHAPTER_BOSS_MIN_QUALITY) ? CHAPTER_BOSS_MIN_QUALITY : quality
}

/** 旧档低于橙的本章 Boss 抬到橙；小兵 / 精英不改。 */
export function ensureChapterBossQuality(enc: Encounter): Encounter {
  if (!isChapterBoss(enc)) return enc
  enc.quality = clampChapterBossQuality(enc.quality)
  return enc
}

/** 六种订单刷出权重。槽位仍是 5，类型按此袋抽。 */
export const ENCOUNTER_KIND_WEIGHTS: Readonly<Record<EncounterKind, number>> = {
  enemy: 4,
  blackMerchant: 2,
  passerby: 2,
  pawn: 2,
  artisan: 2,
  bulkBuy: 2,
}

export const ENCOUNTER_KINDS: readonly EncounterKind[] = [
  'enemy',
  'blackMerchant',
  'passerby',
  'pawn',
  'artisan',
  'bulkBuy',
]

export const TRADE_KINDS: readonly EncounterKind[] = [
  'blackMerchant',
  'passerby',
  'pawn',
  'artisan',
  'bulkBuy',
]

export const MARKET_KIND_WEIGHTS: Readonly<Record<Exclude<EncounterKind, 'enemy'>, number>> = {
  blackMerchant: ENCOUNTER_KIND_WEIGHTS.blackMerchant,
  passerby: ENCOUNTER_KIND_WEIGHTS.passerby,
  pawn: ENCOUNTER_KIND_WEIGHTS.pawn,
  artisan: ENCOUNTER_KIND_WEIGHTS.artisan,
  bulkBuy: ENCOUNTER_KIND_WEIGHTS.bulkBuy,
}

export const MERCHANT_KINDS: readonly MerchantKind[] = ['blackMerchant', 'passerby', 'pawn']

/** 原商人格按此权重抽三种之一。 */
export const MERCHANT_KIND_WEIGHTS: Readonly<Record<MerchantKind, number>> = {
  blackMerchant: 2,
  passerby: 2,
  pawn: 2,
}

/** 战利品只发金币。绿档基准，品质再乘产出倍率。 */
export const LOOT_GOLD_BASE = 6
/** 本章 Boss 战利品相对同品质普通敌人。 */
export const CHAPTER_BOSS_LOOT_MUL = 1.5

export type EncounterLine = {
  itemId: ItemId
  label: string
  need: number
  have: number
  missing: number
  gold?: number
}

export type EnemyNameDef = { id: string; label: string }

export const CHAPTER_BOSS_LABEL = '联盟指挥官'

export const ENEMY_NAME_DEFS: readonly EnemyNameDef[] = [
  { id: 'wolfScout', label: '联盟斥候' },
  { id: 'banditCamp', label: '人类步兵' },
  { id: 'wildBoar', label: '矮人火枪手' },
  { id: 'riverRaider', label: '精灵哨兵' },
  { id: 'hillBrigand', label: '圣光牧师' },
]

const ENEMY_LABEL_MIGRATION: Record<string, string> = {
  狼群斥候: '联盟斥候',
  匪帮营地: '人类步兵',
  山猪: '矮人火枪手',
  河盗: '精灵哨兵',
  山贼: '圣光牧师',
}

/** 旧档敌人显示名换成联盟。首领一律叫联盟指挥官。id 不动。 */
export function migrateDisplayedEnemyLabel(label: unknown, chapterBoss: boolean): string {
  const text = typeof label === 'string' ? label : ''
  if (chapterBoss || text.endsWith('·首领')) return CHAPTER_BOSS_LABEL
  return ENEMY_LABEL_MIGRATION[text] ?? text
}

const GUEST_LABEL_MIGRATION: Record<string, string> = {
  干粮贩: '地精干粮贩',
  矿石掮客: '地精矿石掮客',
  工具贩: '地精工具贩',
  行脚厨子: '巨魔行脚厨子',
  烤肉贩: '巨魔烤肉贩',
  换货路人: '牛头人换货商',
  矿换路人: '牛头人矿换商',
  工具路人: '血精灵工具商',
  干粮路人: '兽人干粮商',
  香料炖路人: '巨魔香料商',
  工具当: '地精工具当',
  干粮当: '地精干粮当',
  烤肉当: '地精烤肉当',
  矿料当: '地精矿料当',
  矿石当: '地精矿石当',
  铜矿当: '地精铜矿当',
}

export function migrateDisplayedGuestLabel(label: unknown): string {
  const text = typeof label === 'string' ? label : ''
  return GUEST_LABEL_MIGRATION[text] ?? text
}

export type BlackMerchantDef = {
  id: string
  label: string
  buyGold: number
  buyOffers: EncounterNeedMap
}

export type ShadyDef = BlackMerchantDef

export type PasserbyDef = {
  id: string
  label: string
  wants: EncounterNeedMap
  offers: EncounterNeedMap
}

export type PawnDef = {
  id: string
  label: string
  pawnWants: EncounterNeedMap
}

export type ArtisanDef = {
  id: string
  label: string
  wants: EncounterNeedMap
  buffMul: number
  buffDurationS: number
}

export type BulkBuyDef = {
  id: string
  label: string
  wants: EncounterNeedMap
}

export const BLACK_MERCHANT_DEFS: readonly BlackMerchantDef[] = [
  { id: 'merchantBuy', label: '地精干粮贩', buyGold: 8, buyOffers: { meal: 1 } },
  { id: 'merchantBuyOre', label: '地精矿石掮客', buyGold: 6, buyOffers: { ore: 2 } },
  { id: 'merchantBuyBlade', label: '地精工具贩', buyGold: 12, buyOffers: { miningTool01: 1 } },
  { id: 'merchantBuyCook', label: '巨魔行脚厨子', buyGold: 14, buyOffers: { meal: 2 } },
  { id: 'merchantBuyRoast', label: '巨魔烤肉贩', buyGold: 16, buyOffers: { roast: 1 } },
]

export const SHADY_DEFS = BLACK_MERCHANT_DEFS

export const PASSERBY_DEFS: readonly PasserbyDef[] = [
  { id: 'merchantBarter', label: '牛头人换货商', wants: { ore: 3 }, offers: { meal: 1 } },
  { id: 'merchantBarterOre', label: '牛头人矿换商', wants: { fish: 3 }, offers: { ore: 2 } },
  { id: 'merchantBarterBlade', label: '血精灵工具商', wants: { ore: 3 }, offers: { miningTool01: 1 } },
  { id: 'merchantBarterCook', label: '兽人干粮商', wants: { meal: 1 }, offers: { ore: 2 } },
  { id: 'merchantBarterStew', label: '巨魔香料商', wants: { stew: 1 }, offers: { spice: 2 } },
]

export const PAWN_DEFS: readonly PawnDef[] = [
  { id: 'merchantPawn', label: '地精工具当', pawnWants: { tool: 1 } },
  { id: 'merchantPawnMeal', label: '地精干粮当', pawnWants: { meal: 1 } },
  { id: 'merchantPawnRoast', label: '地精烤肉当', pawnWants: { roast: 1 } },
  { id: 'merchantPawnWood', label: '地精矿料当', pawnWants: { ore: 3 } },
  { id: 'merchantPawnOre', label: '地精矿石当', pawnWants: { ore: 2 } },
]

export const PAWNSHOP_DEFS = PAWN_DEFS

export const ARTISAN_DEFS: readonly ArtisanDef[] = [
  { id: 'artisanBlade', label: '修工具委托', wants: { tool: 1 }, buffMul: 1.15, buffDurationS: 180 },
  { id: 'artisanMeal', label: '灶头加餐', wants: { meal: 2 }, buffMul: 1.12, buffDurationS: 150 },
  { id: 'artisanStew', label: '炖锅加餐', wants: { stew: 1 }, buffMul: 1.16, buffDurationS: 180 },
  { id: 'artisanPotion', label: '药剂试制', wants: { salve: 1 }, buffMul: 1.18, buffDurationS: 210 },
]

export const BULK_BUY_DEFS: readonly BulkBuyDef[] = [
  { id: 'bulkBlade', label: '工具收购', wants: { tool: 1 } },
  { id: 'bulkMeal', label: '熟食收购', wants: { meal: 2 } },
  { id: 'bulkRoast', label: '烤肉收购', wants: { roast: 2 } },
  { id: 'bulkPotion', label: '药剂收购', wants: { salve: 1 } },
  { id: 'bulkCooked', label: '干粮收购', wants: { meal: 1 } },
]

/** 旧单格出发存档迁进偶遇敌人用。 */
const LEGACY_ORDER_DEFS: ReadonlyArray<{
  id: string
  label: string
  needs: EncounterNeedMap
  lootGold: number
}> = [
  { id: 'scoutRation', label: '斥候干粮', needs: { meal: 2, ore: 1 }, lootGold: 8 },
  { id: 'caravanGuard', label: '商队护卫', needs: { meal: 1, ore: 2, fish: 2 }, lootGold: 12 },
  { id: 'campKitchen', label: '营地开伙', needs: { meal: 3, roast: 1, fish: 2 }, lootGold: 10 },
  { id: 'bladeTrial', label: '备工具出征', needs: { tool: 2, ore: 1 }, lootGold: 14 },
  { id: 'riverWatch', label: '河岸巡守', needs: { meal: 1, fish: 2, ore: 1 }, lootGold: 9 },
  { id: 'timberPost', label: '矿营补给', needs: { ore: 3, meal: 1 }, lootGold: 7 },
]

/** 主线需求池可读的存档切片。炼金等级缺字段时按 1。 */
export type MainNeedPoolSave = {
  knightLevel?: number
  openedModules?: readonly string[]
  stations?: { alchemy?: { stationLevel?: unknown } }
}

/**
 * 某站贡献给主线需求池的产物。
 * 炼金只用当前已解锁药剂 + 通配 anyPotion（不要裸 `potion`）；铭刻出 6 种符文 + 通配 anyRune。
 */
export function mainNeedOutputsOfStation(stationId: StationId, alchemyLevel: unknown = 1): readonly ItemId[] {
  if (stationId === 'alchemy') return [...unlockedPotionIds(alchemyLevel), ANY_POTION_ITEM_ID]
  if (stationId === 'inscription') return [...RUNE_ITEM_IDS, ANY_RUNE_ITEM_ID]
  return stationRelatedItems(stationId).outputs.filter(
    (id) => id !== 'potion' && id !== 'wildCrystal' && !isStationToolId(id) && !isRuneItemId(id),
  )
}

/**
 * 主线需求种类池：只跟当前已解锁工位走。
 * 没写入已开放模块时，只有采药。炼金要等模块打开。
 */
export function mainNeedItemPool(save?: MainNeedPoolSave | null): readonly ItemId[] {
  const alchemyLevel = alchemyStationLevel(save)
  const pool: ItemId[] = []
  const knightSave = {
    knightLevel: save?.knightLevel ?? 1,
    openedModules: save?.openedModules,
  }
  for (const stationId of unlockedStationIds(knightSave)) {
    for (const id of mainNeedOutputsOfStation(stationId, alchemyLevel)) {
      if (!pool.includes(id)) pool.push(id)
    }
  }
  return pool.length > 0 ? pool : [...mainNeedOutputsOfStation('herbalism')]
}

/** 种类是否落在当前已解锁池内（含 tool / potion 标记，以及已落地的药剂 / 专属工具）。 */
export function isAllowedMainNeedKind(itemId: ItemId, pool: readonly ItemId[]): boolean {
  if ((pool as readonly string[]).includes(itemId)) return true
  if (itemId === 'potion' || isAnyPotionNeed(itemId)) {
    return pool.includes('potion') || pool.includes(ANY_POTION_ITEM_ID) || pool.some((id) => isPotionItemId(id))
  }
  if (isPotionItemId(itemId)) {
    return pool.includes(itemId) || pool.includes('potion')
  }
  if (isLegacyGenericToolNeed(itemId) || isStationToolId(itemId) || isAnyRuneNeed(itemId)) {
    return pool.some((id) => isRuneItemId(id)) || pool.includes(ANY_RUNE_ITEM_ID)
  }
  if (isRuneItemId(itemId)) return pool.some((id) => isRuneItemId(id)) || pool.includes(ANY_RUNE_ITEM_ID)
  return false
}

/** 通配占药类 / 符类订单 4/(8+4)≈33%、4/(6+4)=40%。 */
export const MAIN_NEED_ANY_WILDCARD_WEIGHT = 4
export const MAIN_NEED_SPECIFIC_WEIGHT = 1

export function mainNeedItemWeight(itemId: ItemId): number {
  return isWildcardNeedId(itemId) ? MAIN_NEED_ANY_WILDCARD_WEIGHT : MAIN_NEED_SPECIFIC_WEIGHT
}

function pickFromMainNeedPool(
  pool: readonly ItemId[],
  rng?: { rngState: number },
  salt = 0,
): ItemId {
  if (pool.length === 0) return 'herb'
  const weights = pool.map(mainNeedItemWeight)
  const roll = rng ? rollRng(rng) : fracFromSalt(salt, 13)
  return pool[pickWeightedIndex(weights, roll)]
}

/** 已落到具体药 / 符的订单，再按通配权重改成 anyPotion / anyRune。 */
export function applyMainNeedWildcard(itemId: ItemId, pool: readonly ItemId[], roll: number): ItemId {
  if (isPotionItemId(itemId) && pool.includes(ANY_POTION_ITEM_ID)) {
    const specifics = POTION_ITEM_IDS.filter((id) => (pool as readonly string[]).includes(id)).length
    const total = specifics * MAIN_NEED_SPECIFIC_WEIGHT + MAIN_NEED_ANY_WILDCARD_WEIGHT
    if (total > 0 && roll * total < MAIN_NEED_ANY_WILDCARD_WEIGHT) return ANY_POTION_ITEM_ID
  }
  if (isRuneItemId(itemId) && pool.includes(ANY_RUNE_ITEM_ID)) {
    const specifics = RUNE_ITEM_IDS.filter((id) => (pool as readonly string[]).includes(id)).length
    const total = specifics * MAIN_NEED_SPECIFIC_WEIGHT + MAIN_NEED_ANY_WILDCARD_WEIGHT
    if (total > 0 && roll * total < MAIN_NEED_ANY_WILDCARD_WEIGHT) return ANY_RUNE_ITEM_ID
  }
  return itemId
}

/**
 * 六站全开时的种类池。新刷实际抽取走 `mainNeedItemPool`（按当前已解锁工位）。
 * 旧 `tool` 只是种类标记：落地时改抽 `MAIN_NEED_TOOL_POOL`（铭刻符文）。
 * `potion` 同样是种类标记：落地时改抽当前已解锁药剂之一。
 */
export const MAIN_NEED_ITEM_POOL: readonly ItemId[] = mainNeedItemPool({
  knightLevel: STATION_UNLOCK_KNIGHT_MAX,
  openedModules: ['alchemy', 'hunting', 'cooking', 'mining', 'inscription'],
  stations: { alchemy: { stationLevel: 7 } },
})

/** 订单要符文时的 id 池，与铭刻配方同一套。旧名保留给测试。 */
export const MAIN_NEED_TOOL_POOL: readonly ItemId[] = RUNE_ITEM_IDS

/** 档位中心随 demandMul × 章节倍率抬高，对齐数量缩放。 */
export const MAIN_NEED_TOOL_TIER_STEP = 1.8
/** 离中心越远权越低，风格接近品质权重（绿高、高档少）。 */
export const MAIN_NEED_TOOL_TIER_DECAY = 0.55

/** 绿档第 1 章底数。缺表项按 MAIN_NEED_BASE_DEFAULT。专属工具走 `tool` 底数。 */
export const MAIN_NEED_BASE: Readonly<Partial<Record<ItemId, number>>> = {
  meal: 2,
  ore: 2,
  fish: 2,
  tool: 2,
  roast: 2,
  stew: 2,
  potion: 2,
}

export const MAIN_NEED_BASE_DEFAULT = 2

/** 章节需求步进。第 1 章 = 1，之后每章 +15%。不绑战斗 HP 倍率。 */
export const CHAPTER_NEED_STEP = 0.15

/** 本章 Boss 只加数量，不再叠第二种物品。 */
export const CHAPTER_BOSS_NEED_MUL = 1.25

type LegacyOrderSave = Save & {
  currentOrderId?: string
  orderIndex?: number
  orderSubmitted?: boolean
}

type LegacyMerchant = {
  kind: 'merchant'
  id: string
  label: string
  wants?: EncounterNeedMap
  offers?: EncounterNeedMap
  buyGold?: number
  buyOffers?: EncounterNeedMap
  completed?: boolean
}

type LegacyEnemy = {
  kind: 'enemy'
  id: string
  label: string
  quality?: EncounterQuality
  needs?: EncounterNeedMap
  lootGold?: number
  lootDiamonds?: number
  departGold?: number
  submitted?: boolean
  departed?: boolean
  marchEndsAt?: number | null
  combat?: unknown
  lootClaimed?: boolean
  enemyRank?: unknown
  chapterBoss?: unknown
  weaknesses?: unknown
  revealedWeaknesses?: unknown
  /** 旧档远近，hydrate 读完即丢。 */
  distance?: unknown
  /** 旧档强弱，hydrate 读完即丢。 */
  power?: unknown
  targetRuleId?: unknown
  affixId?: unknown
}

type LegacyTrade = {
  kind?: string
  id: string
  label?: string
  quality?: EncounterQuality
  buyGold?: number
  buyOffers?: EncounterNeedMap
  wants?: EncounterNeedMap
  offers?: EncounterNeedMap
  pawnWants?: EncounterNeedMap
  rewardGold?: number
  rewardDiamonds?: number
  buffMul?: number
  buffDurationS?: number
  completed?: boolean
  timedUntil?: unknown
}

export function needEntries(map: EncounterNeedMap): Array<[ItemId, number]> {
  return (Object.entries(map) as Array<[ItemId, number]>).filter(([, qty]) => qty > 0)
}

export function needMapToRules(map: EncounterNeedMap): IoRule[] {
  return needEntries(map).map(([itemId, qty]) => ({ itemId, qty }))
}

export function mergeNeedMaps(...maps: EncounterNeedMap[]): EncounterNeedMap {
  const out: EncounterNeedMap = {}
  for (const map of maps) {
    for (const [itemId, qty] of needEntries(map)) {
      out[itemId] = (out[itemId] ?? 0) + qty
    }
  }
  return out
}

export function isEncounterQuality(value: unknown): value is EncounterQuality {
  return value === 'gray' || value === 'green' || value === 'blue' || value === 'purple' || value === 'orange'
}

export function qualityDef(quality: EncounterQuality): QualityDef {
  return QUALITY_TABLE[quality]
}

/** 产出/需求。品质越高越赚。 */
export function qualityValueRatio(quality: EncounterQuality): number {
  const q = QUALITY_TABLE[quality]
  return q.outputMul / q.demandMul
}

export function scaleQty(qty: number, mul: number): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0
  return Math.max(1, Math.round(qty * mul))
}

export function scaleNeedMap(map: EncounterNeedMap, mul: number): EncounterNeedMap {
  const out: EncounterNeedMap = {}
  for (const [itemId, qty] of needEntries(map)) {
    out[itemId] = scaleQty(qty, mul)
  }
  return out
}

export function scaleGold(gold: number, mul: number): number {
  if (!Number.isFinite(gold) || gold <= 0) return 0
  return Math.max(1, Math.round(gold * mul))
}

export function itemNeedBase(itemId: ItemId): number {
  const key =
    isStationToolId(itemId) || isRuneItemId(itemId) || isAnyRuneNeed(itemId)
      ? 'tool'
      : isPotionItemId(itemId) || isAnyPotionNeed(itemId)
        ? 'potion'
        : itemId
  const base = MAIN_NEED_BASE[key]
  return typeof base === 'number' && base > 0 ? base : MAIN_NEED_BASE_DEFAULT
}

export function isLegacyGenericToolNeed(id: unknown): boolean {
  return isToolItemId(id)
}

/** 新刷交物可落地的物品：种类池里的非通用工具，或锻造专属工具。 */
export function isMainNeedItem(id: unknown): id is ItemId {
  if (typeof id !== 'string') return false
  if (isLegacyGenericToolNeed(id)) return false
  if ((MAIN_NEED_ITEM_POOL as readonly string[]).includes(id)) return true
  if (isPotionItemId(id)) return true
  return isRuneItemId(id)
}

/** 档位中心：第 1 章绿≈1，随品质/章节/Boss 倍率抬高，封顶 20。 */
export function mainNeedToolTierCenter(
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
): number {
  const score =
    qualityDef(quality).demandMul * chapterNeedMul(chapter) * (chapterBoss ? CHAPTER_BOSS_NEED_MUL : 1)
  return Math.max(1, Math.min(STATION_TOOL_COUNT, 1 + (score - 1) * MAIN_NEED_TOOL_TIER_STEP))
}

export function mainNeedToolTierWeights(
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
): number[] {
  const center = mainNeedToolTierCenter(quality, chapter, chapterBoss)
  return Array.from({ length: STATION_TOOL_COUNT }, (_, i) =>
    Math.pow(MAIN_NEED_TOOL_TIER_DECAY, Math.abs(i + 1 - center)),
  )
}

function pickWeightedIndex(weights: readonly number[], roll: number): number {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0)
  const t = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0
  const target = t * Math.max(0, total)
  let acc = 0
  for (let i = 0; i < weights.length; i++) {
    acc += Math.max(0, weights[i])
    if (target < acc) return i
  }
  return Math.max(0, weights.length - 1)
}

function fracFromSalt(salt: number, stride: number): number {
  const n = Number.isFinite(salt) ? Math.abs(Math.floor(salt)) : 0
  return ((n * stride + 3) % 1000) / 1000
}

/** 旧档工具标记落地成符文。低章偏低档，高章/高品质偏后段。 */
export function pickMainNeedTool(
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
  rng?: { rngState: number },
  salt = 0,
): ItemId {
  const roll = rng ? rollRng(rng) : fracFromSalt(salt, 17)
  const idx = pickWeightedIndex(mainNeedToolTierWeights(quality, chapter, chapterBoss).slice(0, RUNE_ITEM_IDS.length), roll)
  return RUNE_ITEM_IDS[Math.min(RUNE_ITEM_IDS.length - 1, idx)]
}

/** 种类池掷到通用工具 / 专属工具时改抽符文；掷到 `potion` 改抽当前已解锁药剂。 */
export function resolveMainNeedItem(
  itemId: ItemId,
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
  rng?: { rngState: number },
  salt = 0,
  alchemyLevel: unknown = 1,
): ItemId {
  if (itemId === 'potion') {
    const roll = rng ? rollRng(rng) : fracFromSalt(salt, 29)
    return pickMainNeedPotion(roll, alchemyLevel)
  }
  if (isRuneItemId(itemId)) return itemId
  if (!isLegacyGenericToolNeed(itemId) && !isStationToolId(itemId)) return itemId
  return pickMainNeedTool(quality, chapter, chapterBoss, rng, salt)
}

/** 新刷交物：已解锁池内的 tool / potion 标记照常 resolve；池外种类改从已解锁池抽。 */
export function resolveUnlockedMainNeedItem(
  itemId: ItemId,
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
  rng?: { rngState: number },
  salt = 0,
  save?: MainNeedPoolSave | null,
): ItemId {
  const pool = mainNeedItemPool(save)
  const alchemyLevel = alchemyStationLevel(save)
  if (isAllowedMainNeedKind(itemId, pool)) {
    const resolved = resolveMainNeedItem(itemId, quality, chapter, chapterBoss, rng, salt, alchemyLevel)
    const roll = rng ? rollRng(rng) : fracFromSalt(salt, 41)
    return applyMainNeedWildcard(resolved, pool, roll)
  }
  return resolveMainNeedItem(
    pickFromMainNeedPool(pool, rng, salt),
    quality,
    chapter,
    chapterBoss,
    rng,
    salt,
    alchemyLevel,
  )
}

/** 章节需求倍率：1 + (chapter-1) * CHAPTER_NEED_STEP。 */
export function chapterNeedMul(chapter: unknown): number {
  return 1 + (normalizeMainChapter(chapter) - 1) * CHAPTER_NEED_STEP
}

/** 战利品金随章：需求 ×0.15，金打半折跟。 */
export const CHAPTER_LOOT_STEP = 0.075

export function chapterLootMul(chapter: unknown): number {
  return 1 + (normalizeMainChapter(chapter) - 1) * CHAPTER_LOOT_STEP
}

export function scaledDemandQty(
  itemId: ItemId,
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
): number {
  const mul =
    qualityDef(quality).demandMul * chapterNeedMul(chapter) * (chapterBoss ? CHAPTER_BOSS_NEED_MUL : 1)
  return Math.max(1, Math.round(itemNeedBase(itemId) * mul))
}

/** 只写 1 个 key 的消耗表。 */
export function scaledMainNeed(
  itemId: ItemId,
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
): EncounterNeedMap {
  return { [itemId]: scaledDemandQty(itemId, quality, chapter, chapterBoss) }
}

export function firstNeedItem(map: EncounterNeedMap, fallback: ItemId = 'meal'): ItemId {
  return needEntries(map)[0]?.[0] ?? fallback
}

export function pickMainNeedItem(
  rng: { rngState: number },
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
  save?: MainNeedPoolSave | null,
): ItemId {
  const pool = mainNeedItemPool(save)
  return resolveMainNeedItem(
    pickFromMainNeedPool(pool, rng),
    quality,
    chapter,
    chapterBoss,
    rng,
    undefined,
    alchemyStationLevel(save),
  )
}

/** 报价 / 买货产出：通用工具改抽专属工具，裸 potion 并进 salve。 */
function resolvedOutputMap(
  map: EncounterNeedMap,
  quality: EncounterQuality,
  chapter: unknown,
  mul: number,
  rng?: { rngState: number },
  salt = 0,
): EncounterNeedMap {
  const itemId = resolveMainNeedItem(firstNeedItem(map), quality, chapter, false, rng, salt)
  const qty = needEntries(map)[0]?.[1] ?? 1
  return { [itemId]: scaleQty(qty, mul) }
}

/** 旧档消耗 / 报价里的通用工具改成专属工具，裸 potion 并进 salve。 */
function remapLegacyNeedMap(
  map: EncounterNeedMap | undefined,
  quality: EncounterQuality,
  chapter: unknown,
  chapterBoss = false,
  salt = 0,
): void {
  if (!map) return
  const bag = map as Record<string, number | undefined>
  for (const [itemId, qty] of Object.entries(bag)) {
    if (typeof qty !== 'number' || qty <= 0) continue
    if (itemId === 'potion' || itemId === 'focusDraft' || itemId === 'wardElixir') {
      const nextId = itemId === 'focusDraft' ? 'doubleMist' : itemId === 'wardElixir' ? 'rushPowder' : 'salve'
      delete bag[itemId]
      bag[nextId] = (bag[nextId] ?? 0) + Math.floor(qty)
      continue
    }
    if (!isLegacyGenericToolNeed(itemId) && !isStationToolId(itemId)) continue
    const resolved = resolveMainNeedItem(
      itemId as ItemId,
      quality,
      chapter,
      chapterBoss,
      undefined,
      salt + (itemId === 'ironTool' ? 17 : itemId === 'mithrilTool' ? 31 : 0),
    )
    if (resolved === itemId) continue
    delete bag[itemId]
    bag[resolved] = (bag[resolved] ?? 0) + Math.floor(qty)
  }
}

function remapEncounterLegacyNeeds(enc: Encounter, chapter: unknown, salt = 0): void {
  const quality = enc.quality
  const chapterBoss = enc.kind === 'enemy' && enc.chapterBoss === true
  if (enc.kind === 'enemy') remapLegacyNeedMap(enc.needs, quality, chapter, chapterBoss, salt)
  else if (enc.kind === 'blackMerchant') remapLegacyNeedMap(enc.buyOffers, quality, chapter, false, salt)
  else if (enc.kind === 'passerby') {
    remapLegacyNeedMap(enc.wants, quality, chapter, false, salt)
    remapLegacyNeedMap(enc.offers, quality, chapter, false, salt + 7)
  } else if (enc.kind === 'pawn') remapLegacyNeedMap(enc.pawnWants, quality, chapter, false, salt)
  else if (enc.kind === 'artisan') remapLegacyNeedMap(enc.wants, quality, chapter, false, salt)
  else if (enc.kind === 'bulkBuy') remapLegacyNeedMap(enc.wants, quality, chapter, false, salt)
}

function remapBoardLegacyNeeds(board: Encounter[] | undefined, chapter: unknown): void {
  if (!board) return
  board.forEach((enc, i) => remapEncounterLegacyNeeds(enc, chapter, i))
}

/** 缺 needs 的旧敌：按品质 / 章节补一张单物品补给。 */
export function enemyNeedsFor(
  quality: EncounterQuality = 'green',
  chapter: unknown = 1,
  chapterBoss = false,
  itemId: ItemId = 'meal',
): EncounterNeedMap {
  return scaledMainNeed(itemId, quality, chapter, chapterBoss)
}

export function enemyLootGoldFor(chapterBoss = false, chapter: unknown = 1): number {
  const base = chapterBoss ? scaleGold(LOOT_GOLD_BASE, CHAPTER_BOSS_LOOT_MUL) : LOOT_GOLD_BASE
  return scaleGold(base, chapterLootMul(chapter))
}

export function pawnGoldForMap(map: EncounterNeedMap): number {
  return needEntries(map).reduce((sum, [itemId, qty]) => sum + pawnUnitGold(itemId) * qty, 0)
}

export function bulkGoldForMap(map: EncounterNeedMap): number {
  return needEntries(map).reduce((sum, [itemId, qty]) => sum + bulkUnitGold(itemId) * qty, 0)
}

export function pawnRewardGold(enc: PawnEncounter, save?: Save): number {
  const base =
    typeof enc.rewardGold === 'number' && enc.rewardGold > 0
      ? enc.rewardGold
      : scaleGold(pawnGoldForMap(enc.pawnWants), qualityDef(enc.quality).outputMul / qualityDef(enc.quality).demandMul)
  return save ? scaleGold(base, tradeGoldMul(save)) : base
}

export function bulkRewardGold(enc: BulkBuyEncounter, save?: Save): number {
  const base = typeof enc.rewardGold === 'number' && enc.rewardGold > 0 ? enc.rewardGold : 0
  return save ? scaleGold(base, tradeGoldMul(save)) : base
}

export function enemyLootPayout(enc: EnemyEncounter, save?: Save): number {
  return enemyLootReward(enc, save).gold
}

export function enemyLootReward(enc: EnemyEncounter, save?: Save): CurrencyPayout {
  const diamonds = readRewardDiamonds(enc.lootDiamonds)
  const raw =
    diamonds > 0
      ? { gold: 0, diamonds }
      : {
          gold: save
            ? scaleGold(typeof enc.lootGold === 'number' && enc.lootGold > 0 ? enc.lootGold : 0, lootGoldMul(save))
            : typeof enc.lootGold === 'number' && enc.lootGold > 0
              ? enc.lootGold
              : 0,
          diamonds: 0,
        }
  if (!hasEncounterAffix(save, enc, 'richVein')) return raw
  return {
    gold: Math.round(raw.gold * DUNGEON_AFFIX_FX.richVeinDiamondMul),
    diamonds: Math.round(raw.diamonds * DUNGEON_AFFIX_FX.richVeinDiamondMul),
  }
}

export function pawnReward(enc: PawnEncounter, save?: Save, now = Date.now()): CurrencyPayout {
  const diamonds = readRewardDiamonds(enc.rewardDiamonds)
  const raw = diamonds > 0 ? { gold: 0, diamonds } : { gold: pawnRewardGold(enc, save), diamonds: 0 }
  return applyMarketPayout(scaleCurrencyPayout(raw, timedRewardMul(enc, now)), save)
}

export function bulkReward(enc: BulkBuyEncounter, save?: Save, now = Date.now()): CurrencyPayout {
  const diamonds = readRewardDiamonds(enc.rewardDiamonds)
  const raw = diamonds > 0 ? { gold: 0, diamonds } : { gold: bulkRewardGold(enc, save), diamonds: 0 }
  return applyMarketPayout(scaleCurrencyPayout(raw, timedRewardMul(enc, now)), save)
}

export function artisanReward(enc: ArtisanEncounter, now = Date.now(), save?: Save): CurrencyPayout {
  return applyMarketPayout(
    scaleCurrencyPayout(
      exclusiveCurrencyPayout(enc.rewardGold, enc.rewardDiamonds ?? 0),
      timedRewardMul(enc, now),
    ),
    save,
  )
}

function rewardRoll(rng?: { rngState: number }, seed = 0, slot = 0): () => number {
  const bag = rng ?? { rngState: normalizeRngState(seed * 17 + slot * 31 + 3) }
  return () => roll01(bag as Save)
}

function applyCurrencyPayout(save: Save, payout: CurrencyPayout): void {
  if (payout.gold > 0) save.gold += payout.gold
  if (payout.diamonds > 0) save.diamonds += payout.diamonds
}

function currencyGainText(payout: CurrencyPayout): string {
  if (payout.diamonds > 0) return `钻石 +${payout.diamonds}`
  if (payout.gold > 0) return `金币 +${payout.gold}`
  return ''
}

/** 开战消耗：始终一整套 needs。再战补给已取消。 */
export function combatSupplyNeeds(_save: Save, enc: EnemyEncounter): EncounterNeedMap {
  return enc.needs
}

export function needLines(save: Save, map: EncounterNeedMap): EncounterLine[] {
  return needEntries(map).map(([itemId, need]) => {
    const have = needHaveQty(save, itemId)
    return {
      itemId,
      label: ITEM_DEF[itemId].label,
      need,
      have,
      missing: Math.max(0, need - have),
    }
  })
}

export function pawnQuoteLines(save: Save, map: EncounterNeedMap): EncounterLine[] {
  return needLines(save, map).map((line) => ({
    ...line,
    gold: pawnUnitGold(line.itemId) * line.need,
  }))
}

export function formatNeedMap(map: EncounterNeedMap): string {
  const lines = needEntries(map)
  if (!lines.length) return '—'
  return lines.map(([itemId, qty]) => `${ITEM_DEF[itemId].label}×${qty}`).join(' + ')
}

export function formatMarchClock(remainS: number): string {
  const safe = Math.max(0, Math.floor(remainS))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function marchRemainS(enc: EnemyEncounter, now = Date.now()): number {
  const combat = enc.combat
  if (!combat || combat.outcome) {
    void now
    return 0
  }
  return Math.max(0, Math.ceil((combat.timeoutAt - now) / 1000))
}

export function isMarching(enc: EnemyEncounter, now = Date.now()): boolean {
  void now
  return isFighting(enc)
}

export function isLootReady(enc: EnemyEncounter, now = Date.now()): boolean {
  void now
  return isCombatWon(enc)
}

export function isEncounterDone(enc: Encounter, now = Date.now()): boolean {
  if (enc.kind === 'enemy') return enc.lootClaimed
  void now
  return enc.completed
}

export function stampLabel(enc: Encounter): string {
  if (enc.kind === 'enemy') return '已领'
  if (enc.kind === 'artisan') return '完成'
  return '成交'
}

export function boardSignature(encounters: readonly Encounter[]): string {
  return encounters.map((enc) => enc.id).join('|')
}

/** 旧档没有同章次数时，沿用累计探索次数，第 1 章已爬过的阶梯还在。 */
export function normalizeExploreAttemptsInChapter(value: unknown, exploreCount: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.floor(value)
  return Number.isFinite(exploreCount) && exploreCount > 0 ? Math.floor(exploreCount) : 0
}

export function exploreAttemptsInChapter(save: Save): number {
  const raw = save.exploreAttemptsInChapter
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.floor(raw)
  return 0
}

/** 折扣前的探索费：章节底数 + 同章次数加成。 */
export function exploreCostBeforeDiscount(chapter: number, attempts: number): number {
  const ch = normalizeMainChapter(chapter)
  const steps = Math.max(0, Math.min(EXPLORE_COST_ATTEMPT_CAP, Math.floor(Number.isFinite(attempts) ? attempts : 0)))
  return EXPLORE_COST_CHAPTER_BASE + (ch - 1) * EXPLORE_COST_PER_CHAPTER + steps * EXPLORE_COST_ATTEMPT_STEP
}

export function exploreCost(save: Save): number {
  const base = exploreCostBeforeDiscount(save.mainChapter, exploreAttemptsInChapter(save))
  return Math.max(1, Math.round(base * exploreCostMul(save)))
}

export function exploreBlockReason(save: Save): string | null {
  const cost = exploreCost(save)
  if (save.gold < cost) return `金币不够：探索要 ${cost}`
  return null
}

export function canExplore(save: Save): boolean {
  return exploreBlockReason(save) === null
}

export function isMerchantKind(kind: string): kind is MerchantKind {
  return kind === 'blackMerchant' || kind === 'passerby' || kind === 'pawn'
}

export function isTradeKind(kind: string): kind is TradeEncounter['kind'] {
  return (
    kind === 'blackMerchant' ||
    kind === 'passerby' ||
    kind === 'pawn' ||
    kind === 'artisan' ||
    kind === 'bulkBuy'
  )
}

export function isMerchantSlot(enc: Encounter): enc is MerchantEncounter {
  return isMerchantKind(enc.kind)
}

export function isTradeSlot(enc: Encounter): enc is TradeEncounter {
  return isTradeKind(enc.kind)
}

const QUALITY_SPAWN_WEIGHTS: Readonly<Record<Exclude<EncounterQuality, 'gray'>, number>> = {
  green: QUALITY_TABLE.green.weight,
  blue: QUALITY_TABLE.blue.weight,
  purple: QUALITY_TABLE.purple.weight,
  orange: QUALITY_TABLE.orange.weight,
}

export function pickWeighted<T extends string>(weights: Readonly<Record<T, number>>, roll: number): T {
  const keys = Object.keys(weights) as T[]
  const total = keys.reduce((sum, key) => sum + Math.max(0, weights[key]), 0)
  const t = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0
  const target = t * Math.max(0, total)
  let acc = 0
  for (const key of keys) {
    acc += Math.max(0, weights[key])
    if (target < acc) return key
  }
  return keys[keys.length - 1]
}

function rollRng(rng: { rngState: number }): number {
  return roll01(rng as Save)
}

export function pickEncounterKind(rng: { rngState: number }): EncounterKind {
  return pickWeighted(ENCOUNTER_KIND_WEIGHTS, rollRng(rng))
}

export function pickMarketKind(rng: { rngState: number }): (typeof TRADE_KINDS)[number] {
  return pickWeighted(MARKET_KIND_WEIGHTS, rollRng(rng))
}

export function pickQuality(rng: { rngState: number }): EncounterQuality {
  return pickWeighted(QUALITY_SPAWN_WEIGHTS, rollRng(rng))
}

export function pickMerchantKind(rng: { rngState: number }): MerchantKind {
  return pickWeighted(MERCHANT_KIND_WEIGHTS, rollRng(rng))
}

export type EncounterSpawnOpts = {
  mainLootClaims?: number
  reservedChapterBoss?: boolean
  /** 有则推进这份 rng；无则用 seed+1 开一份局部骰。 */
  rng?: { rngState: number }
  mainChapter?: number
  /**
   * 新档 / 空板：采矿已开时第 0 格固定铜矿当铺。
   * 采矿未开（含没传存档）不刷这张，第 0 格走普通集市单。
   */
  starterCopperPawn?: boolean
  /** 新档悬赏第 0、1 格固定新手杂兵。探索和老档不走这条。 */
  starterGuideEnemy?: boolean
  /** 生成弱点初始暴露时读科技。 */
  save?: Save
  /** 指定板只刷该板种类；缺省为混合（测试覆盖六种）。 */
  board?: EncounterBoardId
  /** 限时单墙钟。缺省 Date.now()。 */
  now?: number
}

function encounterRng(seed: number, rng?: { rngState: number }): { rngState: number } {
  if (rng) return rng
  const n = Number.isFinite(seed) ? Math.floor(seed) : 0
  return { rngState: normalizeRngState(n + 1) }
}

function makeEnemy(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  forceChapterBoss = false,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): EnemyEncounter {
  const resolvedQuality = forceChapterBoss ? clampChapterBossQuality(quality) : quality
  const name = ENEMY_NAME_DEFS[(seed + slot) % ENEMY_NAME_DEFS.length]
  const q = qualityDef(resolvedQuality)
  const enemyRank = mainlineEnemyRank(resolvedQuality, forceChapterBoss)
  const itemId = rng
    ? pickMainNeedItem(rng, resolvedQuality, chapter, forceChapterBoss, save)
    : resolveUnlockedMainNeedItem(
        pickFromMainNeedPool(mainNeedItemPool(save), undefined, seed + slot),
        resolvedQuality,
        chapter,
        forceChapterBoss,
        undefined,
        seed + slot,
        save,
      )
  const loot = rollCurrencyPayout(
    scaleGold(enemyLootGoldFor(forceChapterBoss, chapter), q.outputMul),
    REWARD_DIAMOND_CHANCE[enemyRank],
    rewardRoll(rng, seed, slot),
  )
  const id = `${name.id}-${resolvedQuality}-${seed}-${slot}`
  return seedInitialRevealedWeaknesses({
    kind: 'enemy',
    id,
    label: forceChapterBoss ? CHAPTER_BOSS_LABEL : name.label,
    quality: resolvedQuality,
    needs: scaledMainNeed(itemId, resolvedQuality, chapter, forceChapterBoss),
    lootGold: loot.gold,
    lootDiamonds: loot.diamonds,
    departed: false,
    combat: null,
    lootClaimed: false,
    enemyRank,
    chapterBoss: forceChapterBoss,
    weaknesses: pickEnemyWeaknesses(seed, slot, enemyRank),
    revealedWeaknesses: [],
    affixId: rollBattlefieldAffix(`${id}:${seed}:${slot}`),
  }, save)
}

function makeBlackMerchant(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  chapter = 1,
): BlackMerchantEncounter {
  const def = BLACK_MERCHANT_DEFS[(seed + slot) % BLACK_MERCHANT_DEFS.length]
  const q = qualityDef(quality)
  return {
    kind: 'blackMerchant',
    id: `${def.id}-${quality}-${seed}-${slot}`,
    label: def.label,
    quality,
    buyGold: scaleGold(def.buyGold, q.demandMul),
    buyOffers: resolvedOutputMap(def.buyOffers, quality, chapter, q.outputMul, undefined, seed + slot),
    completed: false,
  }
}

function makePasserby(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): PasserbyEncounter {
  const def = PASSERBY_DEFS[(seed + slot) % PASSERBY_DEFS.length]
  const q = qualityDef(quality)
  const wantItem = resolveUnlockedMainNeedItem(
    firstNeedItem(def.wants),
    quality,
    chapter,
    false,
    rng,
    seed + slot,
    save,
  )
  return {
    kind: 'passerby',
    id: `${def.id}-${quality}-${seed}-${slot}`,
    label: def.label,
    quality,
    wants: scaledMainNeed(wantItem, quality, chapter),
    offers: resolvedOutputMap(def.offers, quality, chapter, q.outputMul, rng, seed + slot),
    completed: false,
  }
}

function makePawn(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): PawnEncounter {
  const def = PAWN_DEFS[(seed + slot) % PAWN_DEFS.length]
  const q = qualityDef(quality)
  const wantItem = resolveUnlockedMainNeedItem(
    firstNeedItem(def.pawnWants),
    quality,
    chapter,
    false,
    rng,
    seed + slot,
    save,
  )
  const pawnWants = scaledMainNeed(wantItem, quality, chapter)
  const reward = rollCurrencyPayout(
    scaleGold(pawnGoldForMap(pawnWants), q.outputMul / q.demandMul),
    marketDiamondChance(REWARD_DIAMOND_CHANCE.pawn, save),
    rewardRoll(rng, seed, slot),
  )
  return {
    kind: 'pawn',
    id: `${def.id}-${quality}-${seed}-${slot}`,
    label: def.label,
    quality,
    pawnWants,
    rewardGold: reward.gold,
    rewardDiamonds: reward.diamonds,
    completed: false,
  }
}

/** 铜矿在 ITEM_DEF 的 id。新档当铺消耗用这个。 */
export const STARTER_PAWN_ITEM_ID: ItemId = 'ore'
export const STARTER_PAWN_QTY = 2
export const STARTER_PAWN_LABEL = '地精铜矿当'
export const STARTER_PAWN_QUALITY: EncounterQuality = 'green'

export function isStarterCopperPawn(enc: Encounter): enc is PawnEncounter {
  return (
    enc.kind === 'pawn' &&
    (enc.id.startsWith('merchantPawnCopper-') ||
      (enc.label === STARTER_PAWN_LABEL && (enc.pawnWants.ore ?? 0) >= STARTER_PAWN_QTY))
  )
}

export const STARTER_GUIDE_ENEMY_ID = 'guideMinion'
export const STARTER_GUIDE_ENEMY_LABEL = '联盟斥候'
/** 开局亮出前两条；第三条留着，打中才揭。 */
export const STARTER_GUIDE_WEAKNESSES = ['sword', 'fire', 'ice'] as const
export const STARTER_GUIDE_REVEALED = ['sword', 'fire'] as const
/**
 * 新手单消耗草，不消耗药剂。
 * 前期采药约 3～4 秒一轮（表 20s ×0.25，1 人再 ×1.5），草占掉落 70%。开局不能挂自动，引导让玩家连点排队，攒够 2 株再开战。
 */
export const STARTER_GUIDE_HERB_QTY = 2

/** 第 2 格单独前缀，避免和第一张新手单抢合成属性。 */
export const STARTER_HERB_ENEMY_ID = 'guideHerbMinion'
export const STARTER_HERB_ENEMY_LABEL = '人类步兵'
export const STARTER_HERB_ITEM_ID: ItemId = 'herb'
export const STARTER_HERB_QTY = 2
export const STARTER_HERB_WEAKNESSES = ['axe', 'bow', 'lightning'] as const
export const STARTER_HERB_REVEALED = ['axe', 'bow'] as const

export function isStarterGuideEnemy(enc: Encounter): enc is EnemyEncounter {
  return enc.kind === 'enemy' && enc.id.startsWith(`${STARTER_GUIDE_ENEMY_ID}-`)
}

export function isStarterHerbEnemy(enc: Encounter): enc is EnemyEncounter {
  return enc.kind === 'enemy' && enc.id.startsWith(`${STARTER_HERB_ENEMY_ID}-`)
}

/**
 * 新档悬赏第 0 格。绿档杂兵，草 ×2，奖励 6 金。
 * 主线第 4 步出征在熬药之前，首单不消耗药剂。弱点和敌人写死，不走 rng。
 */
export function makeStarterGuideEnemy(seed = 0, slot = 0): EnemyEncounter {
  const id = `${STARTER_GUIDE_ENEMY_ID}-green-${seed}-${slot}`
  return {
    kind: 'enemy',
    id,
    label: STARTER_GUIDE_ENEMY_LABEL,
    quality: 'green',
    needs: { [STARTER_HERB_ITEM_ID]: STARTER_GUIDE_HERB_QTY },
    lootGold: LOOT_GOLD_BASE,
    lootDiamonds: 0,
    departed: false,
    combat: null,
    lootClaimed: false,
    enemyRank: 'minion',
    chapterBoss: false,
    weaknesses: [...STARTER_GUIDE_WEAKNESSES],
    revealedWeaknesses: [...STARTER_GUIDE_REVEALED],
    affixId: rollBattlefieldAffix(id),
  }
}

/**
 * 新档悬赏第 1 格。绿档杂兵，草 ×2，奖励 6 金。
 * 弱点和敌人写死，不走 rng。合成属性仍只认第 0 格。
 */
export function makeStarterHerbEnemy(seed = 0, slot = 1): EnemyEncounter {
  const id = `${STARTER_HERB_ENEMY_ID}-green-${seed}-${slot}`
  return {
    kind: 'enemy',
    id,
    label: STARTER_HERB_ENEMY_LABEL,
    quality: 'green',
    needs: { [STARTER_HERB_ITEM_ID]: STARTER_HERB_QTY },
    lootGold: LOOT_GOLD_BASE,
    lootDiamonds: 0,
    departed: false,
    combat: null,
    lootClaimed: false,
    enemyRank: 'minion',
    chapterBoss: false,
    weaknesses: [...STARTER_HERB_WEAKNESSES],
    revealedWeaknesses: [...STARTER_HERB_REVEALED],
    affixId: rollBattlefieldAffix(id),
  }
}

/** 第一次合成出的 2 档苦工，属性对齐新手单已揭示的第一条弱点。没有这张单则不改。 */
export function starterGuideFuseAttr(save: Save): CombatAttrId | null {
  if (save.workers.some((worker) => worker.qualityTier >= 2)) return null
  const enc = save.encounters.find((row) => isStarterGuideEnemy(row))
  if (!enc || enc.departed || enc.combat) return null
  const revealed = enc.revealedWeaknesses.filter((id) => enc.weaknesses.includes(id))
  return revealed[0] ?? null
}

/** 新档 / 空板第 0 格：绿档当铺，消耗铜矿 ×2，奖励按 pawnUnitGold / rewardGold。 */
export function makeStarterCopperPawn(seed = 0, slot = 0): PawnEncounter {
  const quality = STARTER_PAWN_QUALITY
  const q = qualityDef(quality)
  const pawnWants: EncounterNeedMap = { [STARTER_PAWN_ITEM_ID]: STARTER_PAWN_QTY }
  return {
    kind: 'pawn',
    id: `merchantPawnCopper-${quality}-${seed}-${slot}`,
    label: STARTER_PAWN_LABEL,
    quality,
    pawnWants,
    rewardGold: scaleGold(pawnGoldForMap(pawnWants), q.outputMul / q.demandMul),
    rewardDiamonds: 0,
    completed: false,
  }
}

function makeArtisan(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): ArtisanEncounter {
  const def = ARTISAN_DEFS[(seed + slot) % ARTISAN_DEFS.length]
  const q = qualityDef(quality)
  const wantItem = resolveUnlockedMainNeedItem(
    firstNeedItem(def.wants),
    quality,
    chapter,
    false,
    rng,
    seed + slot,
    save,
  )
  const wants = scaledMainNeed(wantItem, quality, chapter)
  const reward = rollCurrencyPayout(
    scaleGold(pawnGoldForMap(wants), q.outputMul / q.demandMul),
    marketDiamondChance(REWARD_DIAMOND_CHANCE.artisan, save),
    rewardRoll(rng, seed, slot),
  )
  return {
    kind: 'artisan',
    id: `${def.id}-${quality}-${seed}-${slot}`,
    label: def.label,
    quality,
    wants,
    rewardGold: reward.gold,
    rewardDiamonds: reward.diamonds,
    buffMul: 1 + (def.buffMul - 1) * q.outputMul,
    buffDurationS: scaleQty(def.buffDurationS, q.outputMul),
    completed: false,
  }
}

function makeBulkBuy(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): BulkBuyEncounter {
  const def = BULK_BUY_DEFS[(seed + slot) % BULK_BUY_DEFS.length]
  const q = qualityDef(quality)
  const wantItem = resolveUnlockedMainNeedItem(
    firstNeedItem(def.wants),
    quality,
    chapter,
    false,
    rng,
    seed + slot,
    save,
  )
  const wants = scaledMainNeed(wantItem, quality, chapter)
  const reward = rollCurrencyPayout(
    scaleGold(bulkGoldForMap(wants), q.outputMul / q.demandMul),
    marketDiamondChance(REWARD_DIAMOND_CHANCE.bulkBuy, save),
    rewardRoll(rng, seed, slot),
  )
  return {
    kind: 'bulkBuy',
    id: `${def.id}-${quality}-${seed}-${slot}`,
    label: def.label,
    quality,
    wants,
    rewardGold: reward.gold,
    rewardDiamonds: reward.diamonds,
    completed: false,
  }
}

function makeEncounter(
  seed: number,
  slot: number,
  quality: EncounterQuality,
  kind: EncounterKind,
  forceChapterBoss = false,
  chapter = 1,
  rng?: { rngState: number },
  save?: Save,
): Encounter {
  if (kind === 'enemy') return makeEnemy(seed, slot, quality, forceChapterBoss, chapter, rng, save)
  if (kind === 'blackMerchant') return makeBlackMerchant(seed, slot, quality, chapter)
  if (kind === 'passerby') return makePasserby(seed, slot, quality, chapter, rng, save)
  if (kind === 'pawn') return makePawn(seed, slot, quality, chapter, rng, save)
  if (kind === 'artisan') return makeArtisan(seed, slot, quality, chapter, rng, save)
  return makeBulkBuy(seed, slot, quality, chapter, rng, save)
}

function pickKindForBoard(
  rng: { rngState: number },
  board: EncounterBoardId | undefined,
  forceBoss: boolean,
): EncounterKind {
  if (board === 'battlefield' || forceBoss) return 'enemy'
  if (board === 'market') return pickMarketKind(rng)
  return forceBoss ? 'enemy' : pickEncounterKind(rng)
}

/** 采矿未开不放地精铜矿当。没带存档时按未开处理。 */
function wantsStarterCopperPawn(opts: EncounterSpawnOpts): boolean {
  if (!opts.starterCopperPawn || opts.board === 'battlefield') return false
  if (!opts.save || !isStationUnlocked(opts.save, 'mining')) return false
  return true
}

export function encounterFiller(seed: number, opts: EncounterSpawnOpts = {}): (slot: number) => Encounter {
  const safe = Number.isFinite(seed) && seed >= 0 ? Math.floor(seed) : 0
  const claims = normalizeMainLootClaims(opts.mainLootClaims)
  const rng = encounterRng(safe, opts.rng)
  const chapter = normalizeMainChapter(opts.mainChapter)
  const board = opts.board
  let reserved = opts.reservedChapterBoss === true || board === 'market'
  return (slot: number) => {
    const quality = pickQuality(rng)
    const forceBoss = board !== 'market' && !reserved && claims >= MAIN_LOOT_CLAIMS_GOAL
    const kind = pickKindForBoard(rng, board, forceBoss)
    if (forceBoss) reserved = true
    const enc = makeEncounter(safe, slot, quality, kind, forceBoss, chapter, rng, opts.save)
    if (board === 'market' && !(wantsStarterCopperPawn(opts) && slot === 0)) {
      attachTimedMarketOrder(enc, opts.now ?? Date.now(), chapter, false, opts.save)
    }
    return enc
  }
}

function boardSlotClamp(slotCount: number, board?: EncounterBoardId): number {
  const raw = Number.isFinite(slotCount) ? Math.floor(slotCount) : 1
  const max =
    board === 'battlefield' ? BATTLEFIELD_SLOT_MAX : board === 'market' ? MARKET_SLOT_MAX : ENCOUNTER_SLOT_COUNT
  return Math.min(max, Math.max(1, raw))
}

export function generateEncounterBoard(
  seed: number,
  slotCount = ENCOUNTER_SLOT_COUNT,
  opts: EncounterSpawnOpts = {},
): Encounter[] {
  const n = boardSlotClamp(slotCount, opts.board)
  const fill = encounterFiller(seed, opts)
  const board = Array.from({ length: n }, (_, slot) => fill(slot))
  const safe = Number.isFinite(seed) && seed >= 0 ? Math.floor(seed) : 0
  if (wantsStarterCopperPawn(opts) && n >= 1) {
    board[0] = makeStarterCopperPawn(safe, 0)
  }
  if (opts.starterGuideEnemy && opts.board === 'battlefield' && n >= 1) {
    board[0] = makeStarterGuideEnemy(safe, 0)
    if (n >= 2) board[1] = makeStarterHerbEnemy(safe, 1)
  }
  return board
}

function spawnOptsFor(
  save: Save,
  reserved: readonly Encounter[],
  board?: EncounterBoardId,
): EncounterSpawnOpts {
  return {
    mainLootClaims: normalizeMainLootClaims(save.mainLootClaims),
    reservedChapterBoss: board === 'market' ? true : hasLiveChapterBoss(reserved),
    rng: save,
    mainChapter: normalizeMainChapter(save.mainChapter),
    save,
    board,
    now: Date.now(),
  }
}

function isNeedMap(value: unknown): value is EncounterNeedMap {
  return !!value && typeof value === 'object'
}

function readQuality(value: unknown): EncounterQuality {
  return isEncounterQuality(value) ? value : 'green'
}

function isEnemyEncounter(value: unknown): value is EnemyEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as EnemyEncounter
  return (
    enc.kind === 'enemy' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    isNeedMap(enc.needs) &&
    typeof enc.lootGold === 'number' &&
    (enc.submitted === undefined || typeof enc.submitted === 'boolean') &&
    typeof enc.departed === 'boolean' &&
    (enc.combat === null || isEnemyCombat(enc.combat)) &&
    typeof enc.lootClaimed === 'boolean'
  )
}

function isBlackMerchantEncounter(value: unknown): value is BlackMerchantEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as BlackMerchantEncounter
  return (
    enc.kind === 'blackMerchant' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    typeof enc.buyGold === 'number' &&
    isNeedMap(enc.buyOffers) &&
    typeof enc.completed === 'boolean'
  )
}

function isPasserbyEncounter(value: unknown): value is PasserbyEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as PasserbyEncounter
  return (
    enc.kind === 'passerby' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    isNeedMap(enc.wants) &&
    isNeedMap(enc.offers) &&
    typeof enc.completed === 'boolean'
  )
}

function isPawnEncounter(value: unknown): value is PawnEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as PawnEncounter
  return (
    enc.kind === 'pawn' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    isNeedMap(enc.pawnWants) &&
    typeof enc.completed === 'boolean'
  )
}

function isArtisanEncounter(value: unknown): value is ArtisanEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as ArtisanEncounter
  return (
    enc.kind === 'artisan' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    isNeedMap(enc.wants) &&
    typeof enc.rewardGold === 'number' &&
    typeof enc.buffMul === 'number' &&
    typeof enc.buffDurationS === 'number' &&
    typeof enc.completed === 'boolean'
  )
}

function isBulkBuyEncounter(value: unknown): value is BulkBuyEncounter {
  if (!value || typeof value !== 'object') return false
  const enc = value as BulkBuyEncounter
  return (
    enc.kind === 'bulkBuy' &&
    typeof enc.id === 'string' &&
    typeof enc.label === 'string' &&
    isEncounterQuality(enc.quality) &&
    isNeedMap(enc.wants) &&
    typeof enc.rewardGold === 'number' &&
    typeof enc.completed === 'boolean'
  )
}

export function isMerchantEncounter(value: unknown): value is MerchantEncounter {
  return isBlackMerchantEncounter(value) || isPasserbyEncounter(value) || isPawnEncounter(value)
}

export function isEncounter(value: unknown): value is Encounter {
  return (
    isEnemyEncounter(value) ||
    isMerchantEncounter(value) ||
    isArtisanEncounter(value) ||
    isBulkBuyEncounter(value)
  )
}

export function isValidEncounterBoard(value: unknown, slotCount?: number): value is Encounter[] {
  if (!Array.isArray(value) || !value.every(isEncounter)) return false
  if (slotCount == null) {
    return value.length >= 1 && value.length <= ENCOUNTER_SLOT_COUNT
  }
  return value.length === slotCount
}

function slotAt(save: Save, index: number, board: EncounterBoardId = 'battlefield'): Encounter | undefined {
  const slots = encountersOf(save, board)
  if (!Number.isInteger(index) || index < 0 || index >= slots.length) return undefined
  return slots[index]
}

function keptEncounters(encounters: readonly Encounter[], now: number, save?: Save): Encounter[] {
  return encounters.filter((enc) => shouldKeepOnExplore(enc, now, save))
}

function belongsToBoard(enc: Encounter, board: EncounterBoardId): boolean {
  return board === 'battlefield' ? isBattlefieldEncounter(enc) : isMarketEncounter(enc)
}

function slotCountOf(save: Save, board: EncounterBoardId): number {
  return board === 'market' ? marketSlotCount(save) : battlefieldSlotCount(save)
}

function slotMaxOf(board: EncounterBoardId): number {
  return board === 'market' ? MARKET_SLOT_MAX : BATTLEFIELD_SLOT_MAX
}

function boardSizeFor(save: Save, board: EncounterBoardId, now = Date.now()): number {
  const current = encountersOf(save, board).filter((enc) => isEncounter(enc) && belongsToBoard(enc, board))
  const kept = board === 'battlefield' ? keptEncounters(current, now, save) : []
  return Math.max(Math.min(slotMaxOf(board), slotCountOf(save, board)), kept.length)
}

function placeKeptThenFill(
  size: number,
  previous: readonly Encounter[],
  kept: readonly Encounter[],
  fill: (index: number) => Encounter,
  reuseIdle: boolean,
  now = Date.now(),
  save?: Save,
): Encounter[] {
  const out: Array<Encounter | undefined> = Array.from({ length: size })
  const used = new Set<Encounter>()
  for (let i = 0; i < previous.length && i < size; i++) {
    const enc = previous[i]
    if (shouldKeepOnExplore(enc, now, save)) {
      out[i] = enc
      used.add(enc)
    }
  }
  let cursor = 0
  const place = (enc: Encounter) => {
    while (cursor < size && out[cursor]) cursor += 1
    if (cursor < size) {
      out[cursor] = enc
      used.add(enc)
    }
  }
  for (const enc of kept) {
    if (!used.has(enc)) place(enc)
  }
  if (reuseIdle) {
    for (const enc of previous) {
      if (used.has(enc) || shouldKeepOnExplore(enc, now, save)) continue
      place(enc)
    }
  }
  const seedFill = fill
  return Array.from({ length: size }, (_, i) => out[i] ?? seedFill(i))
}

function writeBoard(save: Save, board: EncounterBoardId, next: Encounter[]): Encounter[] {
  if (board === 'market') save.marketEncounters = next
  else save.encounters = next
  return next
}

function resizeOneBoard(save: Save, board: EncounterBoardId, now: number, reuseIdle: boolean): Encounter[] {
  const previous = encountersOf(save, board).filter((enc) => isEncounter(enc) && belongsToBoard(enc, board))
  const size = boardSizeFor(save, board, now)
  const seed = Number.isFinite(save.exploreCount) && save.exploreCount > 0 ? Math.floor(save.exploreCount) : 0
  const kept = board === 'battlefield' ? keptEncounters(previous, now, save) : []
  const reserved = board === 'battlefield' ? previous : save.encounters.filter(isEncounter)
  const fill = encounterFiller(seed, spawnOptsFor(save, reserved, board))
  return writeBoard(save, board, placeKeptThenFill(size, previous, kept, fill, reuseIdle, now, save))
}

/** 按当前格数补齐或收两板；悬赏交战中 / 待领胜 / 战败未清优先保留，可暂超目标格数。 */
export function resizeEncounterBoard(save: Save, now = Date.now()): Encounter[] {
  if (!Array.isArray(save.marketEncounters)) save.marketEncounters = []
  resizeOneBoard(save, 'battlefield', now, true)
  resizeOneBoard(save, 'market', now, true)
  return save.encounters
}

function canRecycleForChapterBoss(enc: Encounter): boolean {
  return isEncounterDone(enc)
}

/**
 * 战利品已满 10 且板上没有未领本章 Boss 时，尽快落下 Boss：
 * 先补空位；没空则回收已领敌人格 / 已完成交易格。
 * 不改交战中 / 待领胜 / 战败未清，也不把未完成交易单直接改成 Boss。
 */
export function ensureChapterBossSpawn(save: Save, now = Date.now()): void {
  if (Array.isArray(save.encounters)) {
    for (const enc of save.encounters) ensureChapterBossQuality(enc)
  }
  if (!shouldForceChapterBoss(save, save.encounters)) return
  const current = save.encounters.filter((enc) => isEncounter(enc) && isBattlefieldEncounter(enc))
  const size = boardSizeFor(save, 'battlefield', now)
  if (current.length < size) {
    resizeOneBoard(save, 'battlefield', now, true)
    if (!shouldForceChapterBoss(save, save.encounters)) return
  }
  const idx = save.encounters.findIndex((enc) => isBattlefieldEncounter(enc) && canRecycleForChapterBoss(enc))
  if (idx < 0) return
  const reserved = save.encounters.filter((_, i) => i !== idx)
  const seed = Number.isFinite(save.exploreCount) && save.exploreCount > 0 ? Math.floor(save.exploreCount) : 0
  const fill = encounterFiller(seed, spawnOptsFor(save, reserved, 'battlefield'))
  save.encounters[idx] = fill(idx)
}

function missingLabels(save: Save, map: EncounterNeedMap): string[] {
  return needLines(save, map)
    .filter((line) => line.missing > 0)
    .map((line) => `${line.label}差 ${line.missing}`)
}

function addNeedMap(save: Save, map: EncounterNeedMap): ActionResult {
  for (const [itemId, qty] of needEntries(map)) {
    const added = addToBank(save, itemId, qty)
    if (!added.ok) return added
  }
  return { ok: true }
}

export function enemyAt(save: Save, index: number): EnemyEncounter | undefined {
  const enc = slotAt(save, index)
  return enc?.kind === 'enemy' ? enc : undefined
}

export function merchantAt(save: Save, index: number): MerchantEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc && isMerchantSlot(enc) ? enc : undefined
}

export function blackMerchantAt(save: Save, index: number): BlackMerchantEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc?.kind === 'blackMerchant' ? enc : undefined
}

export function shadyAt(save: Save, index: number): BlackMerchantEncounter | undefined {
  return blackMerchantAt(save, index)
}

export function passerbyAt(save: Save, index: number): PasserbyEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc?.kind === 'passerby' ? enc : undefined
}

export function pawnAt(save: Save, index: number): PawnEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc?.kind === 'pawn' ? enc : undefined
}

export function pawnshopAt(save: Save, index: number): PawnEncounter | undefined {
  return pawnAt(save, index)
}

export function artisanAt(save: Save, index: number): ArtisanEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc?.kind === 'artisan' ? enc : undefined
}

export function bulkBuyAt(save: Save, index: number): BulkBuyEncounter | undefined {
  const enc = slotAt(save, index, 'market')
  return enc?.kind === 'bulkBuy' ? enc : undefined
}

function enemyStatusReason(enc: EnemyEncounter): string | null {
  const status = combatStatus(enc)
  if (status === 'claimed') return '战利品已领取'
  if (status === 'fighting') return '战斗中'
  if (status === 'win') return '先领取战利品'
  return null
}

function suppliesAlreadyTaken(enc: EnemyEncounter): boolean {
  return enc.submitted === true && !enc.combat
}

export function combatSupplyBlockReason(save: Save, index: number): string | null {
  const enc = enemyAt(save, index)
  if (!enc) return '不是敌人偶遇'
  const status = enemyStatusReason(enc)
  if (status) return status
  if (suppliesAlreadyTaken(enc)) return null
  const missing = missingLabels(save, combatSupplyNeeds(save, enc))
  if (missing.length) return `货不够：${missing.join('、')}`
  return null
}

/** 开战：货不够则失败；货够（或旧档已扣过补给且尚未开过）则扣货并进入战斗。 */
export function startCombatBlockReason(
  save: Save,
  index: number,
  workerIds: readonly string[],
  guests: readonly Worker[] = [],
): string | null {
  const supply = combatSupplyBlockReason(save, index)
  if (supply) return supply
  const enc = enemyAt(save, index)
  if (enc) {
    const pending = combatReturnBlockReason(enc)
    if (pending) return pending
  }
  return combatPartyBlockReason(save, workerIds, guests)
}

export function reinforceCombatBlockReason(
  save: Save,
  index: number,
  workerIds: readonly string[],
  guests: readonly Worker[] = [],
): string | null {
  const enc = enemyAt(save, index)
  if (!enc) return '不是敌人偶遇'
  if (!canReinforceCombat(enc)) {
    if (!isFighting(enc)) return '战斗未进行'
    return `场上已满 ${COMBAT_PARTY_MAX} 人`
  }
  const room = COMBAT_PARTY_MAX - fieldFighterCount(enc)
  return combatPartyBlockReason(save, workerIds, guests, room)
}

export function departBlockReason(
  save: Save,
  index: number,
  workerIds: readonly string[] = [],
  guests: readonly Worker[] = [],
): string | null {
  return startCombatBlockReason(save, index, workerIds, guests)
}

export function canStartCombat(
  save: Save,
  index: number,
  workerIds: readonly string[] = [],
  guests: readonly Worker[] = [],
): boolean {
  return startCombatBlockReason(save, index, workerIds, guests) === null
}

export function canDepartEncounter(
  save: Save,
  index: number,
  workerIds: readonly string[] = [],
  guests: readonly Worker[] = [],
): boolean {
  return canStartCombat(save, index, workerIds, guests)
}

/** 扣光补给、选人开战。不发金币。出战工人保持休息（assignment 仍为 null）。 */
export function startCombat(
  save: Save,
  index: number,
  workerIds: readonly string[],
  now = Date.now(),
  onLog?: CombatLogSink,
  guests: readonly Worker[] = [],
  runePicks?: RunePickMap,
): ActionResult {
  const blocked = startCombatBlockReason(save, index, workerIds, guests)
  if (blocked) return { ok: false, reason: blocked }
  const runeBlocked = runePickBlockReason(save, runePicks)
  if (runeBlocked) return { ok: false, reason: runeBlocked }
  const enc = enemyAt(save, index)
  if (!enc) return { ok: false, reason: '不是敌人偶遇' }
  const party = workerIds
    .map((id) => findCombatPartyWorker(save, id, guests))
    .filter((w): w is Worker => !!w)
  if (!party.length) return { ok: false, reason: '请选择出战苦工' }
  if (!suppliesAlreadyTaken(enc)) {
    const took = takeCosts(save, needMapToRules(combatSupplyNeeds(save, enc)))
    if (!took.ok) return took
  }
  const consumed = consumeRunePicks(save, runePicks)
  if (!consumed.ok) return consumed
  clearWorkersNew(
    save,
    party.filter((w) => !w.guest).map((w) => w.id),
  )
  save.departCount += 1
  save.lastDepartAt = now
  delete enc.submitted
  openCombatMarch(enc, party, now, normalizeMainChapter(save.mainChapter), onLog, save, {
    runes: normalizeRunePicks(runePicks),
  })
  return { ok: true }
}

/** 战斗中增援：不扣补给，只加满血休息工人。不重置敌血与超时。 */
export function reinforceCombat(
  save: Save,
  index: number,
  workerIds: readonly string[],
  now = Date.now(),
  onLog?: CombatLogSink,
  guests: readonly Worker[] = [],
  runePicks?: RunePickMap,
): ActionResult {
  const blocked = reinforceCombatBlockReason(save, index, workerIds, guests)
  if (blocked) return { ok: false, reason: blocked }
  const runeBlocked = runePickBlockReason(save, runePicks)
  if (runeBlocked) return { ok: false, reason: runeBlocked }
  const enc = enemyAt(save, index)
  if (!enc) return { ok: false, reason: '不是敌人偶遇' }
  const party = workerIds
    .map((id) => findCombatPartyWorker(save, id, guests))
    .filter((w): w is Worker => !!w)
  if (!party.length) return { ok: false, reason: '请选择出战苦工' }
  const consumed = consumeRunePicks(save, runePicks)
  if (!consumed.ok) return consumed
  clearWorkersNew(
    save,
    party.filter((w) => !w.guest).map((w) => w.id),
  )
  queueCombatReinforcements(enc, party, now, onLog, save, normalizeRunePicks(runePicks))
  return { ok: true }
}

/** 战败后再增援：同一张订单重开，不扣补给。符文仍消耗。 */
export function reinforceLostBlockReason(
  save: Save,
  index: number,
  workerIds: readonly string[],
  guests: readonly Worker[] = [],
): string | null {
  const enc = enemyAt(save, index)
  if (!enc) return '不是敌人偶遇'
  if (!isCombatLost(enc)) return '战败后才能再增援'
  const pending = combatReturnBlockReason(enc)
  if (pending) return pending
  return combatPartyBlockReason(save, workerIds, guests)
}

export function reinforceLostCombat(
  save: Save,
  index: number,
  workerIds: readonly string[],
  now = Date.now(),
  onLog?: CombatLogSink,
  guests: readonly Worker[] = [],
  runePicks?: RunePickMap,
): ActionResult {
  const blocked = reinforceLostBlockReason(save, index, workerIds, guests)
  if (blocked) return { ok: false, reason: blocked }
  const runeBlocked = runePickBlockReason(save, runePicks)
  if (runeBlocked) return { ok: false, reason: runeBlocked }
  const enc = enemyAt(save, index)
  if (!enc) return { ok: false, reason: '不是敌人偶遇' }
  const party = workerIds
    .map((id) => findCombatPartyWorker(save, id, guests))
    .filter((w): w is Worker => !!w)
  if (!party.length) return { ok: false, reason: '请选择出战苦工' }
  const consumed = consumeRunePicks(save, runePicks)
  if (!consumed.ok) return consumed
  clearWorkersNew(
    save,
    party.filter((w) => !w.guest).map((w) => w.id),
  )
  save.departCount += 1
  save.lastDepartAt = now
  delete enc.submitted
  openCombatMarch(enc, party, now, normalizeMainChapter(save.mainChapter), onLog, save, {
    runes: normalizeRunePicks(runePicks),
  })
  return { ok: true }
}

/** @deprecated 改走 startCombat。无工人时只报「请选择出战工人」。 */
export function departEncounter(save: Save, index: number, now = Date.now()): ActionResult {
  const idle = selectableCombatWorkers(save).slice(0, COMBAT_PARTY_MAX).map((w) => w.id)
  if (!idle.length) return { ok: false, reason: startCombatBlockReason(save, index, []) ?? '请选择出战苦工' }
  return startCombat(save, index, idle, now)
}

export function claimLootBlockReason(save: Save, index: number, now = Date.now()): string | null {
  const enc = enemyAt(save, index)
  if (!enc) return '不是敌人偶遇'
  void now
  if (enc.lootClaimed) return '战利品已领取'
  if (isFighting(enc)) return '战斗尚未结束'
  if (!isCombatWon(enc)) return '战胜后才能领战利品'
  return null
}

export function canClaimLoot(save: Save, index: number, now = Date.now()): boolean {
  return claimLootBlockReason(save, index, now) === null
}

/** 领本章 Boss 战后进下一章：计数清零，场上其它订单保持不动。 */
export function advanceMainChapter(save: Save, _now = Date.now()): void {
  save.mainChapter = normalizeMainChapter(save.mainChapter) + 1
  save.mainLootClaims = 0
  save.exploreAttemptsInChapter = 0
}

function grantCombatLootXp(save: Save, enc: EnemyEncounter): boolean {
  const combat = enc.combat
  if (!combat) return false
  const chapter = normalizeMainChapter(save.mainChapter)
  const amount = workerLootXp(enc.enemyRank, chapter)
  let granted = false
  for (const id of combat.workerIds) {
    const worker = findCombatPartyWorker(save, id)
    if (!worker) continue
    grantWorkerCombatXp(worker, amount, save)
    granted = true
  }
  return granted
}

function lootClaimMessage(payout: CurrencyPayout, grantedXp: boolean, chapterNote?: string): string {
  const xpNote = grantedXp ? '。苦工获得经验' : ''
  const tail = chapterNote ? `。${chapterNote}` : ''
  const gain = currencyGainText(payout) || '金币 +0'
  return `战利品：${gain}${xpNote}${tail}`
}

/** 战胜后领金币或钻石。败不发。不加物资。成功领取计入本章战利品；Boss 领取后进下一章。 */
export function claimLoot(save: Save, index: number, now = Date.now()): ActionResult {
  const blocked = claimLootBlockReason(save, index, now)
  if (blocked) return { ok: false, reason: blocked }
  const enc = enemyAt(save, index)
  if (!enc || enc.kind !== 'enemy') return { ok: false, reason: '不是敌人偶遇' }
  const payout = enemyLootReward(enc, save)
  const grantedXp = grantCombatLootXp(save, enc)
  enc.lootClaimed = true
  grantKnightXp(save, KNIGHT_XP_ENEMY + (isChapterBoss(enc) ? KNIGHT_XP_CHAPTER_BOSS_EXTRA : 0))
  applyCurrencyPayout(save, payout)
  save.mainLootClaims = normalizeMainLootClaims(save.mainLootClaims) + 1
  const notes = settleMonsterSubmit(save, enc)
  if (isChapterBoss(enc)) {
    advanceMainChapter(save, now)
    syncMonsterCodex(save, { grantFirstLight: true })
    return {
      ok: true,
      message: appendMonsterNotes(lootClaimMessage(payout, grantedXp, `进入第 ${save.mainChapter} 章`), notes),
    }
  }
  ensureChapterBossSpawn(save, now)
  syncMonsterCodex(save, { grantFirstLight: true })
  return { ok: true, message: appendMonsterNotes(lootClaimMessage(payout, grantedXp), notes) }
}

export function barterBlockReason(save: Save, index: number): string | null {
  const enc = slotAt(save, index, 'market')
  if (!enc) return '不是路人偶遇'
  if (enc.kind === 'blackMerchant') return '地精奸商不能以物易物'
  if (enc.kind === 'pawn') return '地精当铺不能以物易物'
  if (enc.kind === 'artisan') return '工匠委托不能以物易物'
  if (enc.kind === 'bulkBuy') return '收购不能以物易物'
  if (enc.kind !== 'passerby') return '不是路人偶遇'
  if (enc.completed) return '这笔买卖已完成'
  if (!canAffordCosts(save, needMapToRules(enc.wants))) {
    return `货不够：${missingCostLabels(save, needMapToRules(enc.wants)).join('、')}`
  }
  return null
}

export function buyMerchantBlockReason(save: Save, index: number): string | null {
  const enc = slotAt(save, index, 'market')
  if (!enc) return '不是地精奸商偶遇'
  if (enc.kind === 'passerby') return '路人不能购买'
  if (enc.kind === 'pawn') return '地精当铺不能购买'
  if (enc.kind === 'artisan') return '工匠委托不能购买'
  if (enc.kind === 'bulkBuy') return '收购不能购买'
  if (enc.kind !== 'blackMerchant') return '不是地精奸商偶遇'
  if (enc.completed) return '这笔买卖已完成'
  if (save.gold < enc.buyGold) return `金币不够：购买要 ${enc.buyGold}`
  return null
}

export function pawnBlockReason(save: Save, index: number): string | null {
  const enc = slotAt(save, index, 'market')
  if (!enc) return '不是地精当铺偶遇'
  if (enc.kind === 'blackMerchant') return '地精奸商不能典当'
  if (enc.kind === 'passerby') return '路人不能典当'
  if (enc.kind === 'artisan') return '工匠委托不能典当'
  if (enc.kind === 'bulkBuy') return '收购不能典当'
  if (enc.kind !== 'pawn') return '不是地精当铺偶遇'
  if (enc.completed) return '这笔买卖已完成'
  if (!needEntries(enc.pawnWants).length) return '没有可典当物品'
  if (!canAffordCosts(save, needMapToRules(enc.pawnWants))) {
    return `货不够：${missingCostLabels(save, needMapToRules(enc.pawnWants)).join('、')}`
  }
  return null
}

export function artisanBlockReason(save: Save, index: number): string | null {
  const enc = slotAt(save, index, 'market')
  if (!enc || enc.kind !== 'artisan') return '不是工匠委托'
  if (enc.completed) return '这笔委托已完成'
  if (!needEntries(enc.wants).length) return '没有要交的成品'
  if (!canAffordCosts(save, needMapToRules(enc.wants))) {
    return `成品不够：${missingCostLabels(save, needMapToRules(enc.wants)).join('、')}`
  }
  return null
}

export function bulkBuyBlockReason(save: Save, index: number): string | null {
  const enc = slotAt(save, index, 'market')
  if (!enc || enc.kind !== 'bulkBuy') return '不是收购订单'
  if (enc.completed) return '这笔收购已完成'
  if (!needEntries(enc.wants).length) return '没有要收的成品'
  if (!canAffordCosts(save, needMapToRules(enc.wants))) {
    return `成品不够：${missingCostLabels(save, needMapToRules(enc.wants)).join('、')}`
  }
  return null
}

export function canBarter(save: Save, index: number): boolean {
  return barterBlockReason(save, index) === null
}

export function canBuyMerchant(save: Save, index: number): boolean {
  return buyMerchantBlockReason(save, index) === null
}

export function canPawn(save: Save, index: number): boolean {
  return pawnBlockReason(save, index) === null
}

export function canSubmitArtisan(save: Save, index: number): boolean {
  return artisanBlockReason(save, index) === null
}

export function canBulkBuy(save: Save, index: number): boolean {
  return bulkBuyBlockReason(save, index) === null
}

function grantMarketKnightXp(save: Save, enc: Encounter): void {
  grantKnightXp(save, isTimedMarketOrder(enc) ? KNIGHT_XP_MARKET_TIMED : KNIGHT_XP_MARKET)
}

function markMarketDeal(save: Save, enc: Encounter): void {
  save.starterCopperPawnDone = true
  noteMarketDeal(save, enc)
  grantMarketKnightXp(save, enc)
}

function rejectExpiredTimed(save: Save, enc: Encounter | undefined, now: number): ActionResult | null {
  if (!enc || !isTimedOrderExpired(enc, now)) return null
  removeMarketEncounter(save, enc.id)
  return { ok: false, reason: TIMED_ORDER_EXPIRED_TIP }
}

export function barterMerchant(save: Save, index: number, now = Date.now()): ActionResult {
  const expired = rejectExpiredTimed(save, slotAt(save, index, 'market'), now)
  if (expired) return expired
  const blocked = barterBlockReason(save, index)
  if (blocked) return { ok: false, reason: blocked }
  const enc = passerbyAt(save, index)
  if (!enc) return { ok: false, reason: '不是路人偶遇' }
  const took = takeCosts(save, needMapToRules(enc.wants))
  if (!took.ok) return took
  const added = addNeedMap(save, scaleTimedNeedMap(enc.offers, timedRewardMul(enc, now)))
  if (!added.ok) return added
  enc.completed = true
  markMarketDeal(save, enc)
  return { ok: true, message: appendMonsterNotes('以物易物成交', settleMonsterSubmit(save, enc)) }
}

export function buyMerchant(save: Save, index: number, now = Date.now()): ActionResult {
  const expired = rejectExpiredTimed(save, slotAt(save, index, 'market'), now)
  if (expired) return expired
  const blocked = buyMerchantBlockReason(save, index)
  if (blocked) return { ok: false, reason: blocked }
  const enc = blackMerchantAt(save, index)
  if (!enc) return { ok: false, reason: '不是地精奸商偶遇' }
  save.gold -= enc.buyGold
  const added = addNeedMap(save, scaleTimedNeedMap(enc.buyOffers, timedRewardMul(enc, now)))
  if (!added.ok) return added
  enc.completed = true
  markMarketDeal(save, enc)
  return { ok: true, message: appendMonsterNotes('金币购买成交', settleMonsterSubmit(save, enc)) }
}

export function pawnMerchant(save: Save, index: number, now = Date.now()): ActionResult {
  const expired = rejectExpiredTimed(save, slotAt(save, index, 'market'), now)
  if (expired) return expired
  const blocked = pawnBlockReason(save, index)
  if (blocked) return { ok: false, reason: blocked }
  const enc = pawnAt(save, index)
  if (!enc) return { ok: false, reason: '不是地精当铺偶遇' }
  const payout = pawnReward(enc, save, now)
  const took = takeCosts(save, needMapToRules(enc.pawnWants))
  if (!took.ok) return took
  applyCurrencyPayout(save, payout)
  enc.completed = true
  markMarketDeal(save, enc)
  const gain = currencyGainText(payout)
  return {
    ok: true,
    message: appendMonsterNotes(gain ? `以物换钱成交。${gain}` : '以物换钱成交', settleMonsterSubmit(save, enc)),
  }
}

export function applyWorkshopBuff(
  save: Save,
  mul: number,
  durationS: number,
  now = Date.now(),
  kind: 'artisan' | 'feast' = 'artisan',
): WorkshopBuff {
  const endsAt = now + Math.max(1, durationS) * 1000
  const next: WorkshopBuff = { mul, endsAt, kind }
  save.workshopBuff = next
  if (kind === 'feast') noteFeast(save)
  return next
}

export function workshopBuffRemainS(save: Save, now = Date.now()): number {
  const buff = save.workshopBuff
  if (!buff) return 0
  return Math.max(0, Math.ceil((buff.endsAt - now) / 1000))
}

export function isWorkshopBuffActive(save: Save, now = Date.now()): boolean {
  return workshopBuffRemainS(save, now) > 0
}

export function workshopBuffMul(save: Save, now = Date.now()): number {
  const buff = save.workshopBuff
  if (!buff || now >= buff.endsAt || !Number.isFinite(buff.mul) || buff.mul <= 0) return 1
  return buff.mul
}

export function submitArtisan(save: Save, index: number, now = Date.now()): ActionResult {
  const expired = rejectExpiredTimed(save, slotAt(save, index, 'market'), now)
  if (expired) return expired
  const blocked = artisanBlockReason(save, index)
  if (blocked) return { ok: false, reason: blocked }
  const enc = artisanAt(save, index)
  if (!enc) return { ok: false, reason: '不是工匠委托' }
  const took = takeCosts(save, needMapToRules(enc.wants))
  if (!took.ok) return took
  applyWorkshopBuff(save, enc.buffMul, enc.buffDurationS, now)
  const payout = artisanReward(enc, now, save)
  applyCurrencyPayout(save, payout)
  enc.completed = true
  markMarketDeal(save, enc)
  const pct = Math.round((enc.buffMul - 1) * 100)
  const gain = currencyGainText(payout)
  const buff = `工坊产量 +${pct}% · ${formatMarchClock(enc.buffDurationS)}`
  return {
    ok: true,
    message: appendMonsterNotes(gain ? `委托完成。${buff}。${gain}` : `委托完成。${buff}`, settleMonsterSubmit(save, enc)),
  }
}

export function sellBulk(save: Save, index: number, now = Date.now()): ActionResult {
  const expired = rejectExpiredTimed(save, slotAt(save, index, 'market'), now)
  if (expired) return expired
  const blocked = bulkBuyBlockReason(save, index)
  if (blocked) return { ok: false, reason: blocked }
  const enc = bulkBuyAt(save, index)
  if (!enc) return { ok: false, reason: '不是收购订单' }
  const took = takeCosts(save, needMapToRules(enc.wants))
  if (!took.ok) return took
  const payout = bulkReward(enc, save, now)
  applyCurrencyPayout(save, payout)
  enc.completed = true
  markMarketDeal(save, enc)
  const gain = currencyGainText(payout)
  return {
    ok: true,
    message: appendMonsterNotes(gain ? `收购成交。${gain}` : '收购成交', settleMonsterSubmit(save, enc)),
  }
}

/** 探索不会刷新/替换：交战中、待领胜、战败未清、待出战集结中，以及未领的本章 Boss（含待战）。未开打的普通敌人可刷新。 */
export function isExploreProtected(enc: Encounter, now = Date.now(), save?: Save): boolean {
  if (enc.kind !== 'enemy') return false
  void now
  if (save && hasEncounterMobilization(save, enc.id)) return true
  if (isChapterBoss(enc) && !enc.lootClaimed) return true
  if (
    (isStarterGuideEnemy(enc) || isStarterHerbEnemy(enc)) &&
    !enc.lootClaimed &&
    !enc.departed &&
    !enc.combat
  ) {
    return true
  }
  return isFighting(enc) || isCombatWon(enc) || combatStatus(enc) === 'lose'
}

/** 探索保留格与 `isExploreProtected` 同一套判断。 */
export function shouldKeepOnExplore(enc: Encounter, now = Date.now(), save?: Save): boolean {
  return isExploreProtected(enc, now, save)
}

/** 探索：扣金币，两板各自只替换可刷新格；悬赏保留战斗 / 未领本章 Boss，可暂超目标。不碰地牢。 */
export function exploreBoard(save: Save, now = Date.now()): ActionResult {
  const blocked = exploreBlockReason(save)
  if (blocked) return { ok: false, reason: blocked }
  const cost = exploreCost(save)
  save.gold -= cost
  save.exploreCount += 1
  save.exploreAttemptsInChapter = exploreAttemptsInChapter(save) + 1
  if (!Array.isArray(save.marketEncounters)) save.marketEncounters = []
  expireTimedMarketOrders(save, now)
  resizeOneBoard(save, 'battlefield', now, false)
  resizeOneBoard(save, 'market', now, false)
  syncMonsterCodex(save, { grantFirstLight: true })
  return { ok: true, message: `探索完成。花费 ${cost} 金币` }
}

function findLegacyOrder(id: string | undefined, index: number) {
  const fromId = id ? LEGACY_ORDER_DEFS.find((o) => o.id === id) : undefined
  if (fromId) return fromId
  const safe = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0
  return LEGACY_ORDER_DEFS[safe % LEGACY_ORDER_DEFS.length]
}

function migrateLegacyOrder(save: LegacyOrderSave): void {
  const hasLegacy =
    typeof save.currentOrderId === 'string' ||
    (typeof save.orderIndex === 'number' && Number.isFinite(save.orderIndex))
  if (!hasLegacy) return
  const old = findLegacyOrder(save.currentOrderId, save.orderIndex ?? 0)
  save.encounters[0] = ensureEnemyIntel({
    kind: 'enemy',
    id: old.id,
    label: old.label,
    quality: 'green',
    needs: { ...old.needs },
    lootGold: old.lootGold,
    departed: false,
    combat: null,
    lootClaimed: false,
    enemyRank: 'minion',
    chapterBoss: false,
    weaknesses: [],
    revealedWeaknesses: [],
    ...(save.orderSubmitted === true ? { submitted: true } : {}),
  })
}

function inferMerchantKind(raw: LegacyMerchant): MerchantKind {
  const hasBarter = isNeedMap(raw.wants) && needEntries(raw.wants).length > 0 && isNeedMap(raw.offers)
  const hasBuy = typeof raw.buyGold === 'number' && raw.buyGold > 0 && isNeedMap(raw.buyOffers)
  if (hasBarter) return 'passerby'
  if (hasBuy) return 'blackMerchant'
  return 'passerby'
}

function migrateLegacyMerchant(raw: LegacyMerchant): MerchantEncounter {
  const kind = inferMerchantKind(raw)
  const completed = raw.completed === true
  const label = migrateDisplayedGuestLabel(typeof raw.label === 'string' ? raw.label : MERCHANT_KIND_LABEL[kind])
  const quality = readQuality((raw as { quality?: unknown }).quality)
  if (kind === 'blackMerchant') {
    return {
      kind: 'blackMerchant',
      id: raw.id.startsWith('merchantBuy') ? raw.id : `merchantBuy-${raw.id}`,
      label,
      quality,
      buyGold: typeof raw.buyGold === 'number' ? raw.buyGold : 8,
      buyOffers: isNeedMap(raw.buyOffers) ? { ...raw.buyOffers } : { meal: 1 },
      completed,
    }
  }
  if (kind === 'pawn') {
    const pawnWants = isNeedMap(raw.wants) && needEntries(raw.wants).length ? { ...raw.wants } : { wood: 2 }
    return {
      kind: 'pawn',
      id: raw.id.startsWith('merchantPawn') ? raw.id : `merchantPawn-${raw.id}`,
      label,
      quality,
      pawnWants,
      rewardGold: pawnGoldForMap(pawnWants),
      completed,
    }
  }
  return {
    kind: 'passerby',
    id: raw.id.startsWith('merchantBarter') ? raw.id : `merchantBarter-${raw.id}`,
    label,
    quality,
    wants: isNeedMap(raw.wants) ? { ...raw.wants } : {},
    offers: isNeedMap(raw.offers) ? { ...raw.offers } : {},
    completed,
  }
}

function migrateEnemy(raw: LegacyEnemy): EnemyEncounter {
  // 旧档远近 / 强弱只读一遍：有 loot/needs 则原样留下，缺字段按品质表补。随后不再写入。
  void raw.distance
  void raw.power
  const chapterBoss = raw.chapterBoss === true
  const quality = chapterBoss ? clampChapterBossQuality(readQuality(raw.quality)) : readQuality(raw.quality)
  const lootGold =
    typeof raw.lootGold === 'number'
      ? raw.lootGold
      : typeof raw.departGold === 'number'
        ? raw.departGold
        : scaleGold(enemyLootGoldFor(chapterBoss), qualityDef(quality).outputMul)
  const needs =
    isNeedMap(raw.needs) && needEntries(raw.needs).length
      ? { ...raw.needs }
      : scaledMainNeed('meal', quality, MAIN_CHAPTER_START, chapterBoss)
  const departed = raw.departed === true
  const hasMarch = typeof raw.marchEndsAt === 'number'
  const existingCombat = isEnemyCombat(raw.combat) ? raw.combat : null
  // 旧存档出发当时已发补给金：视为已领取，避免再发。
  const lootClaimed = raw.lootClaimed === true || (departed && !hasMarch && !existingCombat)
  const enemyRank = isEnemyRank(raw.enemyRank) ? raw.enemyRank : mainlineEnemyRank(quality, chapterBoss)
  let combat = existingCombat
  if (lootClaimed) {
    combat = existingCombat && existingCombat.outcome === 'win' ? existingCombat : null
  } else if (!combat && departed && hasMarch) {
    combat = legacyMarchAsWin(
      {
        kind: 'enemy',
        id: raw.id,
        label: migrateDisplayedEnemyLabel(raw.label, chapterBoss),
        quality,
        needs,
        lootGold,
        departed: true,
        combat: null,
        lootClaimed: false,
        enemyRank,
        chapterBoss,
        weaknesses: [],
        revealedWeaknesses: [],
      },
      typeof raw.marchEndsAt === 'number' ? raw.marchEndsAt : 0,
    )
  }
  return ensureEnemyIntel({
    kind: 'enemy',
    id: raw.id,
    label: migrateDisplayedEnemyLabel(raw.label, chapterBoss),
    quality,
    needs,
    lootGold,
    lootDiamonds: readRewardDiamonds(raw.lootDiamonds),
    departed,
    combat,
    lootClaimed,
    enemyRank,
    chapterBoss,
    weaknesses: Array.isArray(raw.weaknesses)
      ? (raw.weaknesses as EnemyEncounter['weaknesses'])
      : [],
    revealedWeaknesses: Array.isArray(raw.revealedWeaknesses)
      ? (raw.revealedWeaknesses as EnemyEncounter['revealedWeaknesses'])
      : [],
    ...(isEnemyTargetRuleId(raw.targetRuleId) ? { targetRuleId: raw.targetRuleId } : {}),
    ...(isDungeonAffixId(raw.affixId) ? { affixId: raw.affixId } : {}),
    ...(raw.submitted === true && !departed && !combat ? { submitted: true } : {}),
  })
}

function readTimedUntil(raw: { timedUntil?: unknown }): { timedUntil?: number } {
  if (typeof raw.timedUntil === 'number' && Number.isFinite(raw.timedUntil) && raw.timedUntil > 0) {
    return { timedUntil: Math.floor(raw.timedUntil) }
  }
  return {}
}

function migrateTrade(raw: LegacyTrade): Encounter | unknown {
  const quality = readQuality(raw.quality)
  const completed = raw.completed === true
  const label = migrateDisplayedGuestLabel(typeof raw.label === 'string' ? raw.label : ENCOUNTER_KIND_LABEL.passerby)
  const kind = raw.kind === 'shady' ? 'blackMerchant' : raw.kind === 'pawnshop' ? 'pawn' : raw.kind
  const timed = readTimedUntil(raw)
  if (kind === 'blackMerchant') {
    return {
      kind: 'blackMerchant',
      id: raw.id,
      label,
      quality,
      buyGold: typeof raw.buyGold === 'number' ? raw.buyGold : 8,
      buyOffers: isNeedMap(raw.buyOffers) ? { ...raw.buyOffers } : { meal: 1 },
      completed,
      ...timed,
    } satisfies BlackMerchantEncounter
  }
  if (kind === 'passerby') {
    return {
      kind: 'passerby',
      id: raw.id,
      label,
      quality,
      wants: isNeedMap(raw.wants) ? { ...raw.wants } : {},
      offers: isNeedMap(raw.offers) ? { ...raw.offers } : {},
      completed,
      ...timed,
    } satisfies PasserbyEncounter
  }
  if (kind === 'pawn') {
    const pawnWants = isNeedMap(raw.pawnWants)
      ? { ...raw.pawnWants }
      : isNeedMap(raw.wants) && needEntries(raw.wants).length
        ? { ...raw.wants }
        : { wood: 2 }
    return {
      kind: 'pawn',
      id: raw.id,
      label,
      quality,
      pawnWants,
      rewardGold: typeof raw.rewardGold === 'number' ? raw.rewardGold : pawnGoldForMap(pawnWants),
      rewardDiamonds: readRewardDiamonds(raw.rewardDiamonds),
      completed,
      ...timed,
    } satisfies PawnEncounter
  }
  if (kind === 'artisan') {
    return {
      kind: 'artisan',
      id: raw.id,
      label,
      quality,
      wants: isNeedMap(raw.wants) ? { ...raw.wants } : { weapon: 1 },
      rewardGold: typeof raw.rewardGold === 'number' ? raw.rewardGold : 0,
      rewardDiamonds: readRewardDiamonds(raw.rewardDiamonds),
      buffMul: typeof raw.buffMul === 'number' && raw.buffMul > 1 ? raw.buffMul : 1.15,
      buffDurationS: typeof raw.buffDurationS === 'number' && raw.buffDurationS > 0 ? raw.buffDurationS : 180,
      completed,
      ...timed,
    } satisfies ArtisanEncounter
  }
  if (kind === 'bulkBuy') {
    const wants = isNeedMap(raw.wants) ? { ...raw.wants } : { meal: 1 }
    return {
      kind: 'bulkBuy',
      id: raw.id,
      label,
      quality,
      wants,
      rewardGold: typeof raw.rewardGold === 'number' ? raw.rewardGold : bulkGoldForMap(wants),
      rewardDiamonds: readRewardDiamonds(raw.rewardDiamonds),
      completed,
      ...timed,
    } satisfies BulkBuyEncounter
  }
  return raw
}

function migrateEncounterSlot(value: unknown): Encounter | unknown {
  if (!value || typeof value !== 'object') return value
  const raw = value as { kind?: string }
  if (raw.kind === 'enemy') return migrateEnemy(raw as LegacyEnemy)
  if (raw.kind === 'merchant') return migrateLegacyMerchant(raw as LegacyMerchant)
  if (
    raw.kind === 'shady' ||
    raw.kind === 'blackMerchant' ||
    raw.kind === 'passerby' ||
    raw.kind === 'pawnshop' ||
    raw.kind === 'pawn' ||
    raw.kind === 'artisan' ||
    raw.kind === 'bulkBuy'
  ) {
    return migrateTrade(raw as LegacyTrade)
  }
  return value
}

function hydrateWorkshopBuff(save: Save): void {
  const raw = save as Save & { workshopBuff?: unknown }
  const buff = raw.workshopBuff
  if (!buff || typeof buff !== 'object') {
    raw.workshopBuff = null
    return
  }
  const rec = buff as { mul?: unknown; endsAt?: unknown; kind?: unknown }
  if (typeof rec.mul === 'number' && rec.mul > 0 && typeof rec.endsAt === 'number' && Number.isFinite(rec.endsAt)) {
    raw.workshopBuff = {
      mul: rec.mul,
      endsAt: rec.endsAt,
      kind: rec.kind === 'feast' ? 'feast' : 'artisan',
    }
    return
  }
  raw.workshopBuff = null
}

function migrateBoardSlots(value: unknown): Encounter[] {
  if (!Array.isArray(value)) return []
  return value.map((slot) => migrateEncounterSlot(slot) as Encounter).filter(isEncounter)
}

function splitLegacyBoards(save: LegacyOrderSave, migrated: Encounter[], incomingMarket: Encounter[]): void {
  const mixed = migrated.some(isMarketEncounter)
  if (mixed) {
    save.encounters = migrated.filter(isBattlefieldEncounter)
    save.marketEncounters = [...migrated.filter(isMarketEncounter), ...incomingMarket.filter(isMarketEncounter)]
    return
  }
  save.encounters = migrated.filter(isBattlefieldEncounter)
  save.marketEncounters = incomingMarket.filter(isMarketEncounter)
}

function seedEmptyBoards(save: LegacyOrderSave): void {
  save.encounters = generateEncounterBoard(save.exploreCount, battlefieldSlotCount(save), {
    ...spawnOptsFor(save, [], 'battlefield'),
    board: 'battlefield',
  })
  save.marketEncounters = generateEncounterBoard(save.exploreCount + 17, marketSlotCount(save), {
    ...spawnOptsFor(save, save.encounters, 'market'),
    board: 'market',
    starterCopperPawn: true,
  })
}

/** 旧存档补双板；混合单板拆成悬赏 / 商场；单格出发字段迁进悬赏第 0 格敌人。 */
export function hydrateEncounterFields(save: Save): Save {
  const raw = save as LegacyOrderSave
  raw.exploreCount =
    Number.isFinite(raw.exploreCount) && raw.exploreCount > 0 ? Math.floor(raw.exploreCount) : 0
  raw.exploreAttemptsInChapter = normalizeExploreAttemptsInChapter(raw.exploreAttemptsInChapter, raw.exploreCount)
  raw.departCount =
    Number.isFinite(raw.departCount) && raw.departCount > 0 ? Math.floor(raw.departCount) : 0
  raw.lastDepartAt =
    typeof raw.lastDepartAt === 'number' && Number.isFinite(raw.lastDepartAt) ? raw.lastDepartAt : null
  hydrateMainChapterFields(raw)
  hydrateWorkshopBuff(raw)

  const migrated = migrateBoardSlots(raw.encounters)
  const incomingMarket = migrateBoardSlots(raw.marketEncounters)
  const empty = migrated.length === 0 && incomingMarket.length === 0

  if (empty) {
    seedEmptyBoards(raw)
    migrateLegacyOrder(raw)
  } else {
    splitLegacyBoards(raw, migrated, incomingMarket)
  }

  resizeEncounterBoard(raw)
  ensureChapterBossSpawn(raw)
  for (const enc of raw.encounters) {
    if (enc.kind !== 'enemy') continue
    ensureEnemyIntel(enc, 0, 0, raw)
    ensureBattlefieldAffix(enc)
    hydrateCombatRoster(raw, enc)
    if (enc.combat && enc.combat.outcome === null) {
      ensureCombatShield(enc, enc.combat.startedAt, raw)
    }
  }
  remapBoardLegacyNeeds(raw.encounters, raw.mainChapter)
  remapBoardLegacyNeeds(raw.marketEncounters, raw.mainChapter)
  hydrateDungeonFields(raw)
  expireTimedMarketOrders(raw)
  delete raw.currentOrderId
  delete raw.orderIndex
  delete raw.orderSubmitted
  syncMonsterCodex(raw, { grantFirstLight: false })
  return raw
}
