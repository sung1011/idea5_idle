import { addToBank, itemQty } from './bank'
import { grantHerbProbes } from './herbPvp'
import { isModuleUnlocked } from './moduleUnlock'
import { ITEM_DEF } from './tables'
import { addVault } from './treasureMine'
import type { ActionResult, ItemId, Save, TreasureId } from './types'

export type PvpMilestoneDef = {
  tier: 1 | 2 | 3
  need: number
  title: string
  rewardLabel: string
  diamonds: number
  probes?: number
  items?: readonly { itemId: ItemId; qty: number }[]
  vault?: readonly { id: TreasureId; qty: number }[]
}

export const HERB_DAILY_MILESTONES: readonly PvpMilestoneDef[] = [
  {
    tier: 1,
    need: 2,
    title: '除草 2 块',
    rewardLabel: '💎10 · 砂金20',
    diamonds: 10,
    vault: [{ id: 'sandGold', qty: 20 }],
  },
  {
    tier: 2,
    need: 5,
    title: '除草 5 块',
    rewardLabel: '💎16 · 侦测1',
    diamonds: 16,
    probes: 1,
  },
  {
    tier: 3,
    need: 9,
    title: '除草 9 块',
    rewardLabel: '💎24 · 砂金40 · 珠宝25',
    diamonds: 24,
    vault: [
      { id: 'sandGold', qty: 40 },
      { id: 'jewel', qty: 25 },
    ],
  },
]

export const BEAST_DAILY_MILESTONES: readonly PvpMilestoneDef[] = [
  {
    tier: 1,
    need: 1,
    title: '挑战 1 场',
    rewardLabel: '💎10 · 兽骨1 · 兽筋1',
    diamonds: 10,
    items: [
      { itemId: 'beastBone', qty: 1 },
      { itemId: 'beastSinew', qty: 1 },
    ],
  },
  {
    tier: 2,
    need: 2,
    title: '挑战 2 场',
    rewardLabel: '💎16 · 油脂1 · 兽骨1',
    diamonds: 16,
    items: [
      { itemId: 'beastFat', qty: 1 },
      { itemId: 'beastBone', qty: 1 },
    ],
  },
  {
    tier: 3,
    need: 3,
    title: '挑战 3 场',
    rewardLabel: '💎24 · 心脏1 · 油脂1',
    diamonds: 24,
    items: [
      { itemId: 'beastHeart', qty: 1 },
      { itemId: 'beastFat', qty: 1 },
    ],
  },
]

export type PvpMilestoneView = PvpMilestoneDef & {
  current: number
  claimed: boolean
  claimable: boolean
}

export function herbTodayClearedCount(save: Save): number {
  const state = save.herbPvp
  if (!state) return 0
  return Math.max(0, Math.floor(state.dayCleared ?? 0))
}

export function beastTodayChallengeCount(save: Save): number {
  const state = save.beastPvp
  if (!state) return 0
  const explicit = Math.max(0, Math.floor(state.dayChallenges ?? 0))
  return state.playerDamage > 0 ? Math.max(1, explicit) : explicit
}

export function herbDailyMilestoneViews(save: Save): PvpMilestoneView[] {
  const current = herbTodayClearedCount(save)
  const claimedSet = new Set(save.herbPvp?.dayMilestonesClaimed ?? [])
  return HERB_DAILY_MILESTONES.map((def) => {
    const claimed = claimedSet.has(def.tier)
    return {
      ...def,
      current,
      claimed,
      claimable: !claimed && current >= def.need,
    }
  })
}

export function beastDailyMilestoneViews(save: Save): PvpMilestoneView[] {
  const current = beastTodayChallengeCount(save)
  const claimedSet = new Set(save.beastPvp?.dayMilestonesClaimed ?? [])
  return BEAST_DAILY_MILESTONES.map((def) => {
    const claimed = claimedSet.has(def.tier)
    return {
      ...def,
      current,
      claimed,
      claimable: !claimed && current >= def.need,
    }
  })
}

export function hasClaimablePvpMilestone(save: Save): boolean {
  if (isModuleUnlocked(save, 'herb') && herbDailyMilestoneViews(save).some((m) => m.claimable)) {
    return true
  }
  if (isModuleUnlocked(save, 'beast') && beastDailyMilestoneViews(save).some((m) => m.claimable)) {
    return true
  }
  return false
}

function payMilestoneDef(save: Save, def: PvpMilestoneDef): string {
  const parts: string[] = []
  if (def.diamonds > 0) {
    save.diamonds += def.diamonds
    parts.push(`钻石 +${def.diamonds}`)
  }
  if (def.probes && def.probes > 0) {
    grantHerbProbes(save, def.probes)
    parts.push(`侦测仪 +${def.probes}`)
  }
  if (def.items) {
    for (const row of def.items) {
      addToBank(save, row.itemId, row.qty)
      parts.push(`${ITEM_DEF[row.itemId].label} ×${row.qty}`)
    }
  }
  if (def.vault) {
    const labels: Partial<Record<TreasureId, string>> = {
      sandGold: '砂金',
      jewel: '珠宝',
      jade: '美玉',
    }
    for (const row of def.vault) {
      addVault(save, row.id, row.qty)
      parts.push(`${labels[row.id] ?? row.id} +${row.qty}`)
    }
  }
  return parts.join('、')
}

export function claimHerbDailyMilestone(save: Save, tier: 1 | 2 | 3): ActionResult {
  const state = save.herbPvp
  if (!state) return { ok: false, reason: '割草尚未初始化' }
  const def = HERB_DAILY_MILESTONES.find((m) => m.tier === tier)
  if (!def) return { ok: false, reason: '没有这一档宝箱' }
  const claimed = Array.isArray(state.dayMilestonesClaimed) ? state.dayMilestonesClaimed : []
  if (claimed.includes(tier)) return { ok: false, reason: '该档宝箱今日已领取' }
  if (herbTodayClearedCount(save) < def.need) {
    return { ok: false, reason: `今日需除草满 ${def.need} 块` }
  }
  state.dayMilestonesClaimed = [...claimed, tier]
  const text = payMilestoneDef(save, def)
  return { ok: true, message: `开启割草宝箱：${text}` }
}

export function claimBeastDailyMilestone(save: Save, tier: 1 | 2 | 3): ActionResult {
  const state = save.beastPvp
  if (!state) return { ok: false, reason: '困兽尚未初始化' }
  const def = BEAST_DAILY_MILESTONES.find((m) => m.tier === tier)
  if (!def) return { ok: false, reason: '没有这一档宝箱' }
  const claimed = Array.isArray(state.dayMilestonesClaimed) ? state.dayMilestonesClaimed : []
  if (claimed.includes(tier)) return { ok: false, reason: '该档宝箱今日已领取' }
  if (beastTodayChallengeCount(save) < def.need) {
    return { ok: false, reason: `今日需挑战困兽满 ${def.need} 场` }
  }
  state.dayMilestonesClaimed = [...claimed, tier]
  const text = payMilestoneDef(save, def)
  return { ok: true, message: `开启讨伐宝箱：${text}` }
}

export type BeastRecipeCardView = {
  id: 'boneSoup' | 'hunterSkewer' | 'beastFeast' | 'beastOil'
  title: string
  outputBadge: string
  effect: string
  costLine: string
  canCraft: boolean
}

export function beastStationRecipeViews(
  save: Save,
  stationId: 'cooking' | 'alchemy',
): BeastRecipeCardView[] {
  if (stationId === 'cooking') {
    const bone = itemQty(save, 'beastBone')
    const sinew = itemQty(save, 'beastSinew')
    const heart = itemQty(save, 'beastHeart')
    const meat = itemQty(save, 'meat')
    const spice = itemQty(save, 'spice')
    const soupStock = itemQty(save, 'boneSoup')
    const skewerStock = itemQty(save, 'hunterSkewer')
    return [
      {
        id: 'boneSoup',
        title: '骨汤 ×5',
        outputBadge: `库存 ${soupStock}`,
        effect: '营地高阶伙食：巨量回血并清抵劳损',
        costLine: `兽骨 ${bone}/1 · 肉 ${meat}/10`,
        canCraft: bone >= 1 && meat >= 10,
      },
      {
        id: 'hunterSkewer',
        title: '猎人肉串 ×5',
        outputBadge: `库存 ${skewerStock}`,
        effect: '营地高阶伙食：回血并赐下轮赶工提速',
        costLine: `兽筋 ${sinew}/1 · 香料 ${spice}/10`,
        canCraft: sinew >= 1 && spice >= 10,
      },
      {
        id: 'beastFeast',
        title: '酋长宴',
        outputBadge: '即刻生效',
        effect: '全工坊所有站点产量 ×1.2，持续 1 小时',
        costLine: `野兽心脏 ${heart}/1 · 肉 ${meat}/20 · 香料 ${spice}/10`,
        canCraft: heart >= 1 && meat >= 20 && spice >= 10,
      },
    ]
  }
  const fat = itemQty(save, 'beastFat')
  const herb = itemQty(save, 'herb')
  const oilStock = itemQty(save, 'beastOil')
  return [
    {
      id: 'beastOil',
      title: '狂兽油 ×3',
      outputBadge: `库存 ${oilStock}`,
      effect: '药剂槽秘药：营地 3 名苦工效率 ×2，持续 3 分钟',
      costLine: `困兽油脂 ${fat}/1 · 草 ${herb}/10`,
      canCraft: fat >= 1 && herb >= 10,
    },
  ]
}
