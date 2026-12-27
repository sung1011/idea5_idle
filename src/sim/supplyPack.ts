import { bankQty, takeFromBank } from './bank'
import { hydrateEmblems } from './emblems'
import { grantKnightXp } from './knightLevel'
import { noteExtraMarketDeal } from './mainlineStats'
import { POTION_ITEM_IDS } from './tables'
import type { ActionResult, ItemId, Save } from './types'

/** 可批量打包消耗的低阶基础工坊素材（按库存多寡依次扣减）。 */
export const SUPPLY_PACK_MATERIALS: readonly ItemId[] = [
  'herb',
  'meat',
  'ore',
  'slag',
  'spice',
  'blood',
  'tooth',
  'meal',
]

/** 药剂溢流回收时，每种药剂强制保留的安全底线瓶数，避免抽干战备药。 */
export const SURPLUS_POTION_KEEP_EACH = 10

export type SupplyPackOfferId = 'dustPack' | 'bloodlineLock' | 'warChest' | 'potionPack'

export type SupplyPackOffer = {
  id: SupplyPackOfferId
  label: string
  needMaterials: number
  usesSurplusPotions?: boolean
  rewardText: string
}

export const SUPPLY_PACK_OFFERS: readonly SupplyPackOffer[] = [
  {
    id: 'dustPack',
    label: '徽记重铸粉 ×3',
    needMaterials: 18,
    rewardText: '用于锻造苦工常驻徽记',
  },
  {
    id: 'bloodlineLock',
    label: '血统锁定符 ×1',
    needMaterials: 32,
    rewardText: '合成苦工时 100% 锁定主苦工种族',
  },
  {
    id: 'warChest',
    label: '部落战备折现',
    needMaterials: 15,
    rewardText: '兑换 140 金币 + 35 酋长经验',
  },
  {
    id: 'potionPack',
    label: '余药提纯 ×2粉',
    needMaterials: 20,
    usesSurplusPotions: true,
    rewardText: '各保留10瓶后回收20瓶余药，换重铸粉×2 + 80金币',
  },
]

export function packableMaterialTotal(save: Save): number {
  return SUPPLY_PACK_MATERIALS.reduce((sum, id) => sum + bankQty(save, id), 0)
}

export function packableSurplusPotionTotal(save: Save): number {
  return POTION_ITEM_IDS.reduce((sum, id) => sum + Math.max(0, bankQty(save, id) - SURPLUS_POTION_KEEP_EACH), 0)
}

function consumePackMaterials(save: Save, need: number): boolean {
  if (packableMaterialTotal(save) < need) return false
  let remain = need
  // 优先消耗库存最多的基础素材，保护紧缺品类
  const sorted = [...SUPPLY_PACK_MATERIALS].sort((a, b) => bankQty(save, b) - bankQty(save, a))
  for (const id of sorted) {
    if (remain <= 0) break
    const have = bankQty(save, id)
    if (have <= 0) continue
    const take = Math.min(have, remain)
    takeFromBank(save, id, take)
    remain -= take
  }
  return remain === 0
}

function consumeSurplusPotions(save: Save, need: number): boolean {
  if (packableSurplusPotionTotal(save) < need) return false
  let remain = need
  const sorted = [...POTION_ITEM_IDS].sort((a, b) => bankQty(save, b) - bankQty(save, a))
  for (const id of sorted) {
    if (remain <= 0) break
    const surplus = Math.max(0, bankQty(save, id) - SURPLUS_POTION_KEEP_EACH)
    if (surplus <= 0) continue
    const take = Math.min(surplus, remain)
    takeFromBank(save, id, take)
    remain -= take
  }
  return remain === 0
}

/** 集市军需打包台：批量消耗低阶溢出素材或多余药剂，兑换重铸粉 / 血统锁定符 / 战备金与经验。 */
export function exchangeSupplyPack(save: Save, offerId: SupplyPackOfferId): ActionResult {
  hydrateEmblems(save)
  const offer = SUPPLY_PACK_OFFERS.find((o) => o.id === offerId)
  if (!offer) return { ok: false, reason: '未知的打包方案' }

  if (offer.usesSurplusPotions) {
    if (!consumeSurplusPotions(save, offer.needMaterials)) {
      return {
        ok: false,
        reason: `溢出药剂不足（每种保留 ${SURPLUS_POTION_KEEP_EACH} 瓶，当前可回收 ${packableSurplusPotionTotal(save)}/${offer.needMaterials}）`,
      }
    }
    noteExtraMarketDeal(save)
    save.emblemDust = (save.emblemDust ?? 0) + 2
    save.gold += 80
    return { ok: true, message: `余药提纯：徽记重铸粉 +2、金币 +80` }
  }

  if (!consumePackMaterials(save, offer.needMaterials)) {
    return {
      ok: false,
      reason: `基础素材不足（需 ${offer.needMaterials}，当前 ${packableMaterialTotal(save)}）`,
    }
  }
  noteExtraMarketDeal(save)

  if (offerId === 'dustPack') {
    save.emblemDust = (save.emblemDust ?? 0) + 3
    return { ok: true, message: `打包换得徽记重铸粉 ×3` }
  }
  if (offerId === 'bloodlineLock') {
    save.bloodlineLocks = (save.bloodlineLocks ?? 0) + 1
    return { ok: true, message: `打包换得血统锁定符 ×1` }
  }
  save.gold += 140
  grantKnightXp(save, 35)
  return { ok: true, message: `军需折现：金币 +140，酋长经验 +35` }
}
