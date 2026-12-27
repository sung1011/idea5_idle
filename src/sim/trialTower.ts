import { emblemAttackMul, emblemSpeedMul, emblemTakenMul, hydrateEmblems, workerHasEmblem } from './emblems'
import { workerLiveStats } from './combat'
import { COMBAT_ATTR_LABEL } from './combatAttrs'
import type { ActionResult, CombatAttrId, Save, Worker } from './types'

export const TRIAL_TOWER_UNLOCK_LEVEL = 6
export const TRIAL_TOWER_TEAM_MAX = 3

export type TrialAffixDef = {
  id: string
  name: string
  desc: string
  favoredAttrs: readonly CombatAttrId[]
  enemyHpMul: number
  enemyAtkMul: number
  favoredDmgMul: number
}

export const WEEKLY_TRIAL_AFFIX_SETS: readonly [TrialAffixDef, TrialAffixDef][] = [
  [
    {
      id: 'flameSurge',
      name: '烈焰涌动',
      desc: '火/雷/光属性伤害 +35%',
      favoredAttrs: ['fire', 'lightning', 'light'],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.0,
      favoredDmgMul: 1.35,
    },
    {
      id: 'ironBastion',
      name: '钢铁壁垒',
      desc: '守卫护甲增强，生命 +20%',
      favoredAttrs: [],
      enemyHpMul: 1.2,
      enemyAtkMul: 1.0,
      favoredDmgMul: 1.0,
    },
  ],
  [
    {
      id: 'bladeDance',
      name: '利刃乱舞',
      desc: '剑/匕/枪属性伤害 +35%',
      favoredAttrs: ['sword', 'dagger', 'polearm'],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.0,
      favoredDmgMul: 1.35,
    },
    {
      id: 'fierceBlow',
      name: '狂暴重压',
      desc: '守卫攻击力 +18%',
      favoredAttrs: [],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.18,
      favoredDmgMul: 1.0,
    },
  ],
  [
    {
      id: 'frostArcane',
      name: '冰暗共鸣',
      desc: '冰/风/暗属性伤害 +35%',
      favoredAttrs: ['ice', 'wind', 'dark'],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.0,
      favoredDmgMul: 1.35,
    },
    {
      id: 'endlessVigor',
      name: '坚韧图腾',
      desc: '守卫生命 +15%、攻击 +10%',
      favoredAttrs: [],
      enemyHpMul: 1.15,
      enemyAtkMul: 1.1,
      favoredDmgMul: 1.0,
    },
  ],
  [
    {
      id: 'heavyCrush',
      name: '重器碾压',
      desc: '斧/杖/弓属性伤害 +35%',
      favoredAttrs: ['axe', 'staff', 'bow'],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.0,
      favoredDmgMul: 1.35,
    },
    {
      id: 'warDrum',
      name: '战鼓齐鸣',
      desc: '全队士气高涨，双方攻击 +15%',
      favoredAttrs: [],
      enemyHpMul: 1.0,
      enemyAtkMul: 1.15,
      favoredDmgMul: 1.15,
    },
  ],
]

export type TrialTowerState = {
  /** 已通关的最高层数（0 表示尚未通关第 1 层）。 */
  highestFloor: number
  /** 今日已领取扫荡奖励的日期键（YYYY-MM-DD）。 */
  lastSweepDay: string | null
  /** 最近一次挑战简报。 */
  lastReport: string | null
}

export function blankTrialTower(): TrialTowerState {
  return { highestFloor: 0, lastSweepDay: null, lastReport: null }
}

export function hydrateTrialTower(save: Save): TrialTowerState {
  if (!save.trialTower || typeof save.trialTower !== 'object') {
    save.trialTower = blankTrialTower()
  }
  const st = save.trialTower
  if (typeof st.highestFloor !== 'number' || !Number.isFinite(st.highestFloor) || st.highestFloor < 0) {
    st.highestFloor = 0
  }
  st.highestFloor = Math.floor(st.highestFloor)
  if (typeof st.lastSweepDay !== 'string') st.lastSweepDay = null
  if (typeof st.lastReport !== 'string') st.lastReport = null
  return st
}

export function trialWeekIndex(now = Date.now()): number {
  const weekMs = 7 * 24 * 60 * 60 * 1000
  return Math.floor(now / weekMs)
}

export function currentTrialAffixes(now = Date.now()): readonly [TrialAffixDef, TrialAffixDef] {
  const idx = Math.abs(trialWeekIndex(now)) % WEEKLY_TRIAL_AFFIX_SETS.length
  return WEEKLY_TRIAL_AFFIX_SETS[idx]
}

export function trialDayKey(now = Date.now()): string {
  const d = new Date(now)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function isTrialTowerUnlocked(save: Save): boolean {
  return (save.knightLevel ?? 1) >= TRIAL_TOWER_UNLOCK_LEVEL
}

export type TrialFloorPreview = {
  floor: number
  bossName: string
  weaknesses: CombatAttrId[]
  recommendPower: number
  rewardText: string
  isMilestone: boolean
}

const FLOOR_WEAK_POOL: readonly CombatAttrId[] = [
  'sword',
  'axe',
  'bow',
  'fire',
  'ice',
  'lightning',
  'polearm',
  'dagger',
  'light',
  'dark',
]

export function trialFloorPreview(floor: number, now = Date.now()): TrialFloorPreview {
  const f = Math.max(1, Math.floor(floor))
  const [a1, a2] = currentTrialAffixes(now)
  const w1 = FLOOR_WEAK_POOL[(f * 3) % FLOOR_WEAK_POOL.length]
  const w2 = FLOOR_WEAK_POOL[(f * 3 + 4) % FLOOR_WEAK_POOL.length]
  const basePower = Math.round(210 * Math.pow(1.18, f - 1) * a1.enemyHpMul * a2.enemyHpMul * a2.enemyAtkMul)
  const isMilestone = f % 5 === 0
  const diamonds = isMilestone ? 18 + f * 2 : 5 + Math.floor(f / 2)
  const dust = isMilestone ? 3 : 1
  const rewardText = isMilestone
    ? `💎${diamonds} · 重铸粉×${dust} · 血统锁定符×1`
    : `💎${diamonds} · 重铸粉×${dust} · 金币+${60 + f * 25}`
  const titles = ['赤岩哨兵', '黑铁卫队长', '裂谷战象', '熔核裁决者', '星陨大酋长']
  const bossName = `${titles[(f - 1) % titles.length]} · 第${f}层`
  return {
    floor: f,
    bossName,
    weaknesses: [w1, w2],
    recommendPower: basePower,
    rewardText,
    isMilestone,
  }
}

export function trialWorkerPower(w: Worker, save?: Save): number {
  const st = workerLiveStats(w, save)
  // spd 为出手间隔（秒），越小攻速越快，按每秒输出 (atk / spd) 折算战力
  return Math.round(st.hp * 0.45 + (st.atk / Math.max(0.5, st.spd)) * 30)
}

export function evaluateTrialTeamScore(
  workers: readonly Worker[],
  preview: TrialFloorPreview,
  now = Date.now(),
): { score: number; matchedWeak: number; favoredHits: number } {
  const [a1, a2] = currentTrialAffixes(now)
  let total = 0
  let matchedWeak = 0
  let favoredHits = 0

  for (const w of workers) {
    const base = trialWorkerPower(w)
    const attrs = w.combatAttrs ?? []
    const weakHits = attrs.filter((id) => preview.weaknesses.includes(id)).length
    const favored = attrs.some((id) => a1.favoredAttrs.includes(id) || a2.favoredAttrs.includes(id))
    matchedWeak += weakHits
    if (favored) favoredHits += 1

    const weakMul = 1 + weakHits * 0.22
    const affixMul = favored ? a1.favoredDmgMul * a2.favoredDmgMul : 1
    const embAtk = emblemAttackMul(w)
    const embSpd = emblemSpeedMul(w, w.hp, w.hpMax)
    const embDef = 1 / emblemTakenMul(w)
    const embExtra =
      (workerHasEmblem(w, 'breakPursuit') ? 1.12 : 1) *
      (workerHasEmblem(w, 'bloodLeech') ? 1.1 : 1) *
      (workerHasEmblem(w, 'keenScout') ? 1.06 : 1)
    const hpRatio = w.hpMax > 0 ? Math.max(0.25, w.hp / w.hpMax) : 1
    total += base * weakMul * affixMul * embAtk * embSpd * embDef * embExtra * hpRatio
  }

  return { score: Math.round(total), matchedWeak, favoredHits }
}

/** 挑战下一层部落试炼塔：即时按配队弱点 + 本周词缀 + 徽记词条演算胜负并结算首通奖励。 */
export function challengeTrialFloor(
  save: Save,
  workerIds: readonly string[],
  now = Date.now(),
): ActionResult & { won?: boolean; floor?: number } {
  hydrateEmblems(save)
  const st = hydrateTrialTower(save)
  if (!isTrialTowerUnlocked(save)) {
    return { ok: false, reason: `酋长 ${TRIAL_TOWER_UNLOCK_LEVEL} 级解锁部落试炼塔` }
  }
  const picks = workerIds
    .slice(0, TRIAL_TOWER_TEAM_MAX)
    .map((id) => save.workers.find((w) => w.id === id))
    .filter((w): w is Worker => !!w && w.hp > 0)
  if (!picks.length) return { ok: false, reason: '请至少选择 1 名存活苦工挑战' }

  const floor = st.highestFloor + 1
  const preview = trialFloorPreview(floor, now)
  const evalRes = evaluateTrialTeamScore(picks, preview, now)
  const won = evalRes.score >= preview.recommendPower
  const weakLabels = preview.weaknesses.map((id) => COMBAT_ATTR_LABEL[id]).join('/')

  if (!won) {
    const gap = Math.max(1, preview.recommendPower - evalRes.score)
    st.lastReport = `第${floor}层惜败（战力评估 ${evalRes.score}/${preview.recommendPower}，建议针对弱点 ${weakLabels} 或佩戴徽记后再战）`
    return { ok: true, won: false, floor, message: `第${floor}层差 ${gap} 战力，调整弱点或徽记再试！` }
  }

  st.highestFloor = floor
  const diamonds = preview.isMilestone ? 18 + floor * 2 : 5 + Math.floor(floor / 2)
  const dust = preview.isMilestone ? 3 : 1
  const gold = 60 + floor * 25
  save.diamonds += diamonds
  save.gold += gold
  save.emblemDust = (save.emblemDust ?? 0) + dust
  if (preview.isMilestone) {
    save.bloodlineLocks = (save.bloodlineLocks ?? 0) + 1
  }
  st.lastReport = `首通第${floor}层！命中弱点 ${evalRes.matchedWeak} 次、词缀共鸣 ${evalRes.favoredHits} 人，获 💎${diamonds} + 重铸粉×${dust}${preview.isMilestone ? ' + 血统锁定符×1' : ''}`
  return {
    ok: true,
    won: true,
    floor,
    message: `首通第${floor}层！获得钻石 +${diamonds}、重铸粉 +${dust}${preview.isMilestone ? '、血统锁定符 +1' : ''}`,
  }
}

export function canSweepTrialTower(save: Save, now = Date.now()): boolean {
  const st = hydrateTrialTower(save)
  return isTrialTowerUnlocked(save) && st.highestFloor >= 1 && st.lastSweepDay !== trialDayKey(now)
}

/** 每日扫荡：按历史最高层数一键领走重铸粉、钻石与金币。 */
export function sweepTrialTower(save: Save, now = Date.now()): ActionResult {
  hydrateEmblems(save)
  const st = hydrateTrialTower(save)
  if (!isTrialTowerUnlocked(save)) {
    return { ok: false, reason: `酋长 ${TRIAL_TOWER_UNLOCK_LEVEL} 级解锁部落试炼塔` }
  }
  if (st.highestFloor < 1) return { ok: false, reason: '请先首通第 1 层后再扫荡' }
  const today = trialDayKey(now)
  if (st.lastSweepDay === today) return { ok: false, reason: '今日已完成试炼扫荡' }

  const sweepFloor = Math.max(1, st.highestFloor - 3)
  const diamonds = 4 + sweepFloor * 2
  const dust = 1 + Math.floor(sweepFloor / 4)
  const gold = 80 + sweepFloor * 30
  save.diamonds += diamonds
  save.gold += gold
  save.emblemDust = (save.emblemDust ?? 0) + dust
  st.lastSweepDay = today
  st.lastReport = `每日扫荡第${sweepFloor}层：获 💎${diamonds} + 重铸粉×${dust} + 金币+${gold}`
  return { ok: true, message: `试炼扫荡完成：钻石 +${diamonds}、重铸粉 +${dust}、金币 +${gold}` }
}
