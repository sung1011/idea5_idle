<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ENEMY_RANK_LABEL, enemyWeaknessView, fighterRecommendLabel } from '../sim/combatAttrs'
import ActButton from './actButton.vue'
import HelpMark from './helpMark.vue'
import ActIcon from './actIcon.vue'
import CombatAttrIcon from './combatAttrIcon.vue'
import CombatPickSheet from './combatPickSheet.vue'
import { BATTLEFIELD_ACTS, MARKET_ACTS, MARKET_DONE_ACT } from './orderAct'
import {
  canReinforceCombat,
  combatPartyCap,
  combatRosterFighters,
  fieldFighterCount,
  isCombatStunned,
  isFighting,
} from '../sim/combat'
import { allMobilizeCandidates, mobilizationView, workerMobilizeStatus } from '../sim/mobilize'
import {
  bestCombatEmergencyPotion,
  combatWarcryCooldownS,
  isCombatWarcryActive,
  unclaimedPveLootCount,
} from '../sim/combatAid'
import { MARKET_GOLD_SUPPLIES } from '../sim/travelingMerchant'
import { encounterMobilization } from '../sim/mobilizeQuery'
import { combatPhaseOf, encounterMarchCaption, formatRemainClock } from '../sim/march'
import { createAssistWorker, pickCombatCandidates } from '../sim/combatAssist'
import {
  QUALITY_LABEL,
  combatSupplyBlockReason,
  encountersOf,
  exploreCost,
  formatMarchClock,
  isEncounterDone,
  isWorkshopBuffActive,
  stampLabel,
  workshopBuffMul,
  workshopBuffRemainS,
} from '../sim/encounters'
import { timedOrderLine } from '../sim/marketTimed'
import { isModuleUnlocked, moduleLockedTip, moduleNoticeOn, type ModuleId } from '../sim/moduleUnlock'
import ModeHelpSheet from './modeHelpSheet.vue'
import { defineAsyncComponent } from 'vue'
const MonsterCodexSheet = defineAsyncComponent(() => import('./monsterCodexSheet.vue'))
const TrialTowerSheet = defineAsyncComponent(() => import('./trialTowerSheet.vue'))
import { packableMaterialTotal, packableSurplusPotionTotal, SUPPLY_PACK_OFFERS } from '../sim/supplyPack'
import { canSweepTrialTower } from '../sim/trialTower' 
import { modeHelpIdForMainline, modeHelpOf } from './modeHelp'
import {
  DUNGEON_MECHANIC_LABEL,
  dungeonAttemptSummary,
  dungeonEncounters,
  dungeonRefreshCountdownLabel,
  dungeonSupplyBlockReason,
  encounterAffixRows,
  isDungeonEncounter,
  type CombatAffixScope,
  type DungeonAffixId,
} from '../sim/dungeon'
import {
  battlefieldRuneGuideOpenIndex,
  GUIDE_WEAKNESS_CARD_TIP,
  GUIDE_WEAKNESS_PICK_TIP,
  isGuideQuestCombatFlash,
  isGuideQuestFlash,
  isGuideQuestRuneFlash,
} from '../sim/guideQuest'
import { mainChapterTitle, mainLootClaimBarLabel, mainLootClaimFillPct } from '../sim/mainChapter'
import { confirmableRunePicks } from '../sim/runes'
import type { Encounter, EncounterKind, EnemyEncounter, RuneItemId, Worker } from '../sim/types'
import EncounterDealLines from './encounterDealLines.vue'
import EncounterTips from './encounterTips.vue'
import { encounterHpShakeAt } from './encounterTips'
import { CONSUME_SHORT_TIP, isEncounterActionConsumeShort } from './encounterDeal'
import {
  dungeonAffixHelpCopy,
  isDungeonAffixHelpOpen,
  nextDungeonAffixHelp,
} from './dungeonAffixHelp'
import { pendingGuideRunePick, takeGuideRunePickRequest } from './guideQuestNav'
import { actChargeFill, actChargeStunned } from './actCharge'
import { enemyCardButton, enemyPickCopy, type EnemyPickMode } from './enemyCardAction'
import FightingMark from './fightingMark.vue'
import ActChargeBar from './actChargeBar.vue'
import { pushFloatTip } from './floatTips'
import { unlockFlashKey } from './moduleUnlockNav'
import { encounterCardKindTitle } from './encounterKindTitle'
import { guideExploreCue } from './guideExploreCue'
import { appTab } from './appNav'
import { useGameStore } from './gameStore'
import {
  MAINLINE_DENSITY_IDS,
  MAINLINE_DENSITY_LABELS,
  mainlineDensity,
  selectMainlineDensity,
  type MainlineDensityId,
} from './mainlineDensity'
import {
  MAINLINE_TAB_IDS,
  MAINLINE_TAB_LABELS,
  mainlineTab,
  selectMainlineTab,
  type MainlineTabId,
} from './mainlineTabs'
import HpBar from './hpBar.vue'
import WorkerAvatar from './workerAvatar.vue'

const game = useGameStore()
const guideFlashCombat = computed(() => isGuideQuestFlash(game.save, 'combat'))
const guideFlashRune = computed(() => isGuideQuestFlash(game.save, 'rune'))
const exploreCue = computed(() =>
  guideExploreCue(isGuideQuestFlash(game.save, 'explore'), appTab.value === 'encounters', mainlineTab.value),
)
function marchCaption(enc: Encounter) {
  if (enc.kind !== 'enemy') return null
  return encounterMarchCaption(enc, actNow.value)
}
function liveFight(enc: Encounter) {
  return enc.kind === 'enemy' && combatPhaseOf(enc.combat) === 'fighting'
}
function guideFlashEnemy(enc: Encounter) {
  return isGuideQuestCombatFlash(game.save, enc) || (guideFlashRune.value && isGuideQuestRuneFlash(game.save, enc))
}
function guideWeaknessCue(enc: Encounter) {
  return guideFlashCombat.value && isGuideQuestCombatFlash(game.save, enc) && !pickOpen.value
}
function tryOpenGuideRunePick() {
  if (!guideFlashRune.value || pickOpen.value) return
  if (!takeGuideRunePickRequest()) return
  const index = battlefieldRuneGuideOpenIndex(game.save)
  if (index == null) return
  const enc = game.save.encounters[index]
  if (enc?.kind !== 'enemy') return
  if (isFighting(enc) && canReinforceCombat(enc)) openReinforce(index)
  else if (enemyCardButton(enc) === 'loseReinforce') openLoseReinforce(index)
  else openPick(index)
}
const currentTab = computed(() => mainlineTab.value)
const helpOpen = ref(false)
const codexOpen = ref(false)
const trialOpen = ref(false)
const packableTotal = computed(() => packableMaterialTotal(game.save))
const packablePotions = computed(() => packableSurplusPotionTotal(game.save))
const trialSweepReady = computed(() => canSweepTrialTower(game.save, now.value))
const help = computed(() => modeHelpOf(modeHelpIdForMainline(currentTab.value)))
const isDungeonTab = computed(() => currentTab.value === 'dungeon')
const currentDensity = computed(() => mainlineDensity.value)
const isBrief = computed(() => currentDensity.value === 'brief')
const boardEncounters = computed(() => {
  if (isDungeonTab.value) return dungeonEncounters(game.save)
  return encountersOf(game.save, currentTab.value === 'market' ? 'market' : 'battlefield')
})
const dungeonAttemptLabel = computed(() => {
  if (!isDungeonTab.value) return ''
  const { used } = dungeonAttemptSummary(game.save)
  if (used <= 0) return '今日两单'
  return `今日两单 · 已开战 ${used}`
})
const affixHelp = ref<DungeonAffixId | null>(null)
const affixHelpScope = ref<CombatAffixScope>('dungeon')
const affixHelpPos = ref({ left: 8, top: 8 })
const affixHelpBubble = computed(() =>
  affixHelp.value ? dungeonAffixHelpCopy(affixHelp.value, affixHelpScope.value) : null,
)

function closeAffixHelp() {
  affixHelp.value = null
}

function onAffixHelp(ev: MouseEvent, id: DungeonAffixId, scope: CombatAffixScope = 'dungeon') {
  ev.stopPropagation()
  const next = nextDungeonAffixHelp(affixHelp.value, id)
  affixHelp.value = next
  affixHelpScope.value = scope
  if (!next) return
  const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect()
  affixHelpPos.value = {
    left: Math.min(window.innerWidth - 228, Math.max(8, rect.left)),
    top: Math.min(window.innerHeight - 160, rect.bottom + 6),
  }
}

function onDocAffixHelp(ev: PointerEvent) {
  const el = ev.target
  if (!(el instanceof Element)) return
  if (el.closest('[data-dungeon-affix]') || el.closest('[data-dungeon-affix-bubble]')) return
  closeAffixHelp()
}
const cost = computed(() => exploreCost(game.save))
const dungeonRefreshLabel = computed(() => dungeonRefreshCountdownLabel(game.save.elapsedS))
const chapterTitle = computed(() => mainChapterTitle(game.save))
const lootBarLabel = computed(() => mainLootClaimBarLabel(game.save))
const lootBarPct = computed(() => mainLootClaimFillPct(game.save))
const lootBarReady = computed(() => game.save.mainLootClaims >= 10)
const now = computed(() => {
  void game.save.elapsedS
  return Date.now()
})
const actNow = ref(Date.now())
let actTimer = 0
onMounted(() => {
  actNow.value = Date.now()
  actTimer = window.setInterval(() => {
    actNow.value = Date.now()
  }, 100)
  document.addEventListener('pointerdown', onDocAffixHelp)
  tryOpenGuideRunePick()
})
onUnmounted(() => {
  window.clearInterval(actTimer)
  document.removeEventListener('pointerdown', onDocAffixHelp)
})
const buffOn = computed(() => isWorkshopBuffActive(game.save, now.value))
const buffLabel = computed(() => {
  if (!buffOn.value) return ''
  const pct = Math.round((workshopBuffMul(game.save, now.value) - 1) * 100)
  const title = game.save.workshopBuff?.kind === 'feast' ? '酋长宴' : '工匠加持'
  return `${title}：工坊产量 +${pct}% · 剩余 ${formatMarchClock(workshopBuffRemainS(game.save, now.value))}`
})
const pickIndex = ref<number | null>(null)
const pickMode = ref<EnemyPickMode>('start')
const picked = ref<string[]>([])
const assistWorker = ref<Worker | null>(null)
const pickRunes = ref<Partial<Record<string, RuneItemId>>>({})
const pickOpen = computed(() => pickIndex.value !== null)
const pickMax = computed(() => {
  const enc = activeEnemy()
  const cap = combatPartyCap(enc)
  if (pickMode.value === 'reinforce' && enc) return Math.max(0, cap - fieldFighterCount(enc))
  return cap
})
const pickCopy = computed(() => enemyPickCopy(pickMode.value, pickMax.value))
const pickSlotOffset = computed(() => {
  if (pickMode.value !== 'reinforce') return 0
  const enc = activeEnemy()
  return enc ? fieldFighterCount(enc) : 0
})
const pickCandidates = computed(() =>
  pickCombatCandidates(allMobilizeCandidates(game.save), assistWorker.value),
)

function cardRally(enc: Encounter) {
  if (enc.kind !== 'enemy') return null
  return mobilizationView(game.save, encounterMobilization(game.save, enc.id))
}

function tabModule(id: MainlineTabId): ModuleId | null {
  if (id === 'market') return 'market'
  if (id === 'dungeon') return 'dungeon'
  return null
}

function tabLocked(id: MainlineTabId) {
  const moduleId = tabModule(id)
  return moduleId != null && !isModuleUnlocked(game.save, moduleId)
}

function tabNotice(id: MainlineTabId) {
  const moduleId = tabModule(id)
  return moduleId != null && moduleNoticeOn(game.save, moduleId)
}

function selectTab(id: MainlineTabId) {
  const moduleId = tabModule(id)
  if (moduleId && !isModuleUnlocked(game.save, moduleId)) {
    pushFloatTip(moduleLockedTip(moduleId), 'err')
    return
  }
  selectMainlineTab(id)
  if (moduleId) game.markModuleSeen(moduleId)
  closePick()
  closeAffixHelp()
}

watch(
  () => [currentTab.value, game.save.knightLevel, (game.save.openedModules ?? []).join(',')] as const,
  () => {
    if (tabLocked(currentTab.value)) selectMainlineTab('battlefield')
  },
  { immediate: true },
)

function onExplore() {
  game.explore()
}

function activeEnemy(): EnemyEncounter | null {
  const i = pickIndex.value
  if (i == null) return null
  const enc = isDungeonTab.value ? boardEncounters.value[i] : game.save.encounters[i]
  return enc?.kind === 'enemy' ? enc : null
}

function selectDensity(id: MainlineDensityId) {
  selectMainlineDensity(id)
}

function showCardHeader(enc: Encounter) {
  return !isBrief.value || enc.kind === 'enemy'
}

function cardKindTitle(enc: Encounter) {
  return encounterCardKindTitle(enc.kind)
}

function showFightReadout(enc: Encounter) {
  return enc.kind === 'enemy' && (!isBrief.value || isFighting(enc))
}

function dungeonCard(index: number): EnemyEncounter | null {
  const enc = boardEncounters.value[index]
  return enc?.kind === 'enemy' ? enc : null
}

function consumeShort(index: number) {
  if (isDungeonTab.value) {
    const enc = dungeonCard(index)
    const reason = enc ? dungeonSupplyBlockReason(game.save, enc.id) : null
    return !!reason && reason.startsWith('货不够')
  }
  return isEncounterActionConsumeShort(game.save, index, currentTab.value === 'market' ? 'market' : 'battlefield')
}

function warnConsumeShort(index: number) {
  if (consumeShort(index)) pushFloatTip(CONSUME_SHORT_TIP, 'err')
}

function resetPick(mode: EnemyPickMode, index: number) {
  pickMode.value = mode
  pickIndex.value = index
  picked.value = []
  assistWorker.value = null
  pickRunes.value = {}
}

function openPick(index: number) {
  if (consumeShort(index)) {
    pushFloatTip(CONSUME_SHORT_TIP, 'err')
    return
  }
  const blocked = isDungeonTab.value
    ? dungeonSupplyBlockReason(game.save, dungeonCard(index)?.id)
    : combatSupplyBlockReason(game.save, index)
  if (blocked) {
    pushFloatTip(blocked, 'err')
    return
  }
  resetPick('start', index)
}

function openLoseReinforce(index: number) {
  if (isDungeonTab.value) return
  const enc = game.save.encounters[index]
  if (enc?.kind !== 'enemy' || enemyCardButton(enc) !== 'loseReinforce') return
  resetPick('loseReinforce', index)
}

function openReinforce(index: number) {
  const enc = isDungeonTab.value ? dungeonCard(index) : game.save.encounters[index]
  if (enc?.kind !== 'enemy' || !canReinforceCombat(enc)) return
  resetPick('reinforce', index)
}

function closePick() {
  pickIndex.value = null
  pickMode.value = 'start'
  picked.value = []
  assistWorker.value = null
  pickRunes.value = {}
}

watch([guideFlashRune, pendingGuideRunePick], () => {
  tryOpenGuideRunePick()
})

function runePicksForConfirm() {
  return confirmableRunePicks(game.save, pickRunes.value, picked.value)
}

function inviteAssist() {
  assistWorker.value = createAssistWorker(game.save)
}

function togglePick(worker: Worker) {
  if (!workerMobilizeStatus(game.save, worker).pickable) return
  game.clearWorkerNew(worker.id)
  const id = worker.id
  if (picked.value.includes(id)) {
    picked.value = picked.value.filter((x) => x !== id)
    const next = { ...pickRunes.value }
    delete next[id]
    pickRunes.value = next
    return
  }
  if (picked.value.length >= pickMax.value) {
    pushFloatTip(`最多选 ${pickMax.value} 人`, 'err')
    return
  }
  picked.value = [...picked.value, id]
}

function confirmPick() {
  const index = pickIndex.value
  if (index == null) return
  const guests = assistWorker.value ? [assistWorker.value] : []
  const runes = runePicksForConfirm()
  if (pickMode.value === 'reinforce') {
    const dungeonId = isDungeonTab.value ? dungeonCard(index)?.id : null
    const result =
      isDungeonTab.value && dungeonId
        ? game.reinforceDungeonCombat(dungeonId, [...picked.value], guests, runes)
        : game.reinforceCombat(index, [...picked.value], guests, runes)
    if (result.ok) closePick()
    return
  }
  if (pickMode.value === 'loseReinforce') {
    const result = game.reinforceLostCombat(index, [...picked.value], guests, runes)
    if (result.ok) closePick()
    return
  }
  if (consumeShort(index)) {
    pushFloatTip(CONSUME_SHORT_TIP, 'err')
    return
  }
  const dungeonId = isDungeonTab.value ? dungeonCard(index)?.id : null
  const result =
    isDungeonTab.value && dungeonId
      ? game.startDungeonCombat(dungeonId, [...picked.value], guests, runes)
      : game.startCombat(index, [...picked.value], guests, runes)
  if (result.ok) closePick()
}

function spriteKind(kind: EncounterKind) {
  return kind
}

function enemySpriteClass(enc: EnemyEncounter) {
  if (isDungeonEncounter(enc) || enc.enemyRank === 'boss') return 'enemy-boss'
  if (enc.enemyRank === 'elite') return 'enemy-elite'
  return ''
}

function warcryState(enc: EnemyEncounter): { active: boolean; cd: number; label: string } {
  const active = isCombatWarcryActive(enc.combat, actNow.value)
  const cd = combatWarcryCooldownS(enc.combat, actNow.value)
  if (active) return { active: true, cd, label: '战吼中！' }
  if (cd > 0) return { active: false, cd, label: `战吼 ${cd}s` }
  return { active: false, cd: 0, label: '酋长战吼' }
}

function cardClass(enc: Encounter) {
  return {
    [`q-${enc.quality}`]: true,
    compact: isBrief.value,
    done: isEncounterDone(enc, now.value),
    stunned: enc.kind === 'enemy' && !!enc.combat && isCombatStunned(enc.combat, actNow.value),
  }
}

function enemyCardAffixes(enc: Encounter) {
  return enc.kind === 'enemy' ? encounterAffixRows(enc) : []
}

function enemyActStunned(enc: Encounter) {
  if (enc.kind !== 'enemy' || !enc.combat) return false
  return actChargeStunned(enc.combat.stunnedUntil, actNow.value)
}

function enemyHpShakeKey(enc: Encounter) {
  void actNow.value
  return encounterHpShakeAt(enc.id)
}

function rosterFighters(enc: Encounter) {
  return enc.kind === 'enemy' ? combatRosterFighters(enc.combat) : []
}

function rosterWorker(id: string) {
  return game.save.workers.find((worker) => worker.id === id)
}

function combatShield(enc: EnemyEncounter): number | null {
  if (!enc.combat || typeof enc.combat.shield !== 'number') return null
  return enc.combat.shield
}

function weaknessSlots(enc: EnemyEncounter) {
  return enemyWeaknessView(enc).slots
}

function pickEnemy(): EnemyEncounter | null {
  return activeEnemy()
}

function pickRecommend(w: Worker) {
  const enc = pickEnemy()
  return enc ? fighterRecommendLabel(w.combatAttrs, enc) : null
}

const pveLootCount = computed(() => unclaimedPveLootCount(game.save))
const aidPotion = computed(() => bestCombatEmergencyPotion(game.save))

function combatAidState(enc: EnemyEncounter): {
  used: boolean
  canUse: boolean
  label: string
  title: string
} {
  if (enc.combat?.emergencyPotionUsed) {
    return { used: true, canUse: false, label: '已投药', title: '本场战斗已投过急援药剂' }
  }
  const hasWounded = (enc.combat?.workers ?? []).some((w) => w.hp > 0 && w.hp < w.hpMax)
  const pot = aidPotion.value
  if (!pot) {
    return { used: false, canUse: false, label: '无回血药', title: '背包中没有可用的回血药剂' }
  }
  if (!hasWounded) {
    return { used: false, canUse: false, label: `急援×${pot.qty}`, title: `急援 · ${pot.label}×${pot.qty}` }
  }
  return { used: false, canUse: true, label: `投药×${pot.qty}`, title: `投出${pot.label}急援（余 ${pot.qty}）` }
}

function timedLine(enc: Encounter) {
  return timedOrderLine(enc, now.value)
}

</script>

<template>
  <section class="panel encounter">
    <header class="page-head">
      <h2 class="title">PVE</h2>
      <button
        v-if="pveLootCount > 0"
        type="button"
        class="claim-all-btn"
        @click="game.claimAllPve()"
      >一键领({{ pveLootCount }})</button>
      <button type="button" class="codex-btn trial-btn" :class="{ ready: trialSweepReady }" @click="trialOpen = true"><PaintedIcon name="tower" /> 试炼塔</button>
      <button type="button" class="codex-btn" @click="codexOpen = true">图鉴</button>
      <HelpMark @click="helpOpen = true" />
    </header>
    <div class="board-nav">
      <nav class="sub" role="tablist" aria-label="PVE分页">
        <button
          v-for="id in MAINLINE_TAB_IDS"
          :key="id"
          type="button"
          role="tab"
          :aria-selected="currentTab === id"
          :class="{
            on: currentTab === id,
            locked: tabLocked(id),
            'guide-flash':
              (guideFlashCombat && id === 'battlefield') ||
              (exploreCue === 'board' && id === 'battlefield') ||
              (isGuideQuestFlash(game.save, 'market') && id === 'market') ||
              (isGuideQuestFlash(game.save, 'dungeon') && id === 'dungeon'),
            'unlock-pulse': unlockFlashKey === `pve:${id}`,
          }"
          @click="selectTab(id)"
        >
          {{ MAINLINE_TAB_LABELS[id] }}
          <i v-if="tabLocked(id)" class="lock" aria-hidden="true" />
          <i v-else-if="tabNotice(id)" class="notice" aria-hidden="true" />
        </button>
      </nav>
      <nav class="sub density" role="tablist" aria-label="PVE详略">
        <button
          v-for="id in MAINLINE_DENSITY_IDS"
          :key="id"
          type="button"
          role="tab"
          :aria-selected="currentDensity === id"
          :class="{ on: currentDensity === id }"
          @click="selectDensity(id)"
        >
          {{ MAINLINE_DENSITY_LABELS[id] }}
        </button>
      </nav>
    </div>
    <ModeHelpSheet v-if="helpOpen" :title="help.title" :rows="help.rows" @close="helpOpen = false" />
    <MonsterCodexSheet v-if="codexOpen" @close="codexOpen = false" />
    <TrialTowerSheet :open="trialOpen" @close="trialOpen = false" />
    <div class="chapter-head">
      <div class="chapter-line">
        <p class="chapter">{{ chapterTitle }}</p>
        <ActButton
          v-if="!isDungeonTab"
          :class="{ 'guide-flash': exploreCue === 'explore' }"
          :icon="BATTLEFIELD_ACTS.explore.icon"
          :kind="BATTLEFIELD_ACTS.explore.kind"
          :cost="`${cost} 金`"
          @click="onExplore"
        >{{ BATTLEFIELD_ACTS.explore.label }}</ActButton>
      </div>
      <div
        class="loot-bar"
        :class="{ ready: lootBarReady }"
        role="progressbar"
        :aria-valuenow="Math.min(game.save.mainLootClaims, 10)"
        :aria-valuemin="0"
        :aria-valuemax="10"
        :aria-label="lootBarLabel"
      >
        <i class="fill" :style="{ width: lootBarPct + '%' }" />
        <span>{{ lootBarLabel }}</span>
      </div>
    </div>
    <div v-if="isDungeonTab" class="row refresh">
      <p class="refresh-hint" aria-live="polite">
        {{ dungeonRefreshLabel }}
      </p>
    </div>
    <p v-if="buffOn" class="buff">{{ buffLabel }}</p>
    <div v-if="isDungeonTab" class="dungeon-meta">
      <span>{{ dungeonAttemptLabel }}</span>
    </div>
    <div v-if="currentTab === 'market'" class="gold-stall" aria-label="集市军需直购">
      <span class="stall-title">军需直购</span>
      <button
        type="button"
        class="stall-btn"
        :disabled="game.save.gold < MARKET_GOLD_SUPPLIES.greenRecruit.priceGold"
        @click="game.buyMarketSupply('greenRecruit')"
      >
        {{ MARKET_GOLD_SUPPLIES.greenRecruit.label }} · <PaintedIcon name="coin" />{{ MARKET_GOLD_SUPPLIES.greenRecruit.priceGold }}
      </button>
      <button
        type="button"
        class="stall-btn"
        :disabled="game.save.gold < MARKET_GOLD_SUPPLIES.herbProbe.priceGold"
        @click="game.buyMarketSupply('herbProbe')"
      >
        {{ MARKET_GOLD_SUPPLIES.herbProbe.label }} · <PaintedIcon name="coin" />{{ MARKET_GOLD_SUPPLIES.herbProbe.priceGold }}
      </button>
    </div>
    <div v-if="currentTab === 'market'" class="gold-stall pack-stall" aria-label="集市军需打包台">
      <span class="stall-title">
        <PaintedIcon name="crate" /> 军需打包 · 余料 {{ packableTotal }} / 余药 {{ packablePotions }}（粉 {{ game.save.emblemDust ?? 0 }} / 锁 {{ game.save.bloodlineLocks ?? 0 }}）
      </span>
      <button
        v-for="offer in SUPPLY_PACK_OFFERS"
        :key="offer.id"
        type="button"
        class="stall-btn"
        :title="offer.rewardText"
        :disabled="(offer.usesSurplusPotions ? packablePotions : packableTotal) < offer.needMaterials"
        @click="game.exchangeSupplyPack(offer.id)"
      >
        {{ offer.label }} · {{ offer.usesSurplusPotions ? '余药' : '余料' }}×{{ offer.needMaterials }}
      </button>
    </div>

    <div class="board">
      <article v-for="(enc, i) in boardEncounters" :key="enc.id" class="card" :class="cardClass(enc)">
        <EncounterTips :encounter-id="enc.id" />
        <i v-if="isEncounterDone(enc, now)" class="stamp" aria-hidden="true">{{ stampLabel(enc) }}</i>
        <b class="qmark">{{ QUALITY_LABEL[enc.quality] }}</b>

        <template v-if="enc.kind === 'enemy'">
          <i v-if="cardClass(enc).stunned" class="stun-veil" aria-hidden="true" />
          <header v-if="showCardHeader(enc)">
            <i
              v-if="!isBrief"
              class="sprite sprite-encounter"
              :class="[spriteKind(enc.kind), enemySpriteClass(enc), { stunned: cardClass(enc).stunned }]"
              aria-hidden="true"
            />
            <div class="titles">
              <span v-if="cardKindTitle(enc)" class="kind">{{ cardKindTitle(enc) }}</span>
              <span class="tags">
                <i>{{ isDungeonEncounter(enc) ? '地牢' : ENEMY_RANK_LABEL[enc.enemyRank] }}</i>
                <i v-if="isDungeonEncounter(enc)">阶段 {{ enc.dungeonPhase ?? 1 }}/3</i>
                <i v-if="isDungeonEncounter(enc) && enc.dungeonMechanic && !isBrief">
                  {{ DUNGEON_MECHANIC_LABEL[enc.dungeonMechanic] }}
                </i>
                <button
                  v-for="row in enemyCardAffixes(enc)"
                  :key="`${enc.id}-${row.id}`"
                  type="button"
                  class="affix-chip"
                  data-dungeon-affix
                  :aria-pressed="isDungeonAffixHelpOpen(affixHelp, row.id)"
                  :aria-label="`查看 ${row.label} 效果`"
                  @click="onAffixHelp($event, row.id, isDungeonEncounter(enc) ? 'dungeon' : 'battlefield')"
                >
                  <ActIcon :name="BATTLEFIELD_ACTS.affix.icon" />
                  {{ row.label }}
                </button>
              </span>
            </div>
          </header>
          <p class="label">{{ enc.label }}</p>
          <EncounterDealLines :encounter="enc" />
          <p
            v-if="showFightReadout(enc) || guideWeaknessCue(enc)"
            class="weak"
            :class="{ 'guide-flash': guideWeaknessCue(enc) }"
          >
            弱点
            <CombatAttrIcon
              v-for="(slot, si) in weaknessSlots(enc)"
              :key="`${enc.id}-w-${si}`"
              :attr="slot"
            />
            <i
              v-if="combatShield(enc) != null || cardClass(enc).stunned"
              class="shield"
              :class="{ broke: cardClass(enc).stunned }"
            >
              {{ cardClass(enc).stunned ? '破防中' : `盾 ${combatShield(enc)}` }}
            </i>
          </p>
          <p v-if="guideWeaknessCue(enc)" class="guide-note">{{ GUIDE_WEAKNESS_CARD_TIP }}</p>
          <template v-if="enc.combat && liveFight(enc) && (!isBrief || isFighting(enc))">
            <div class="bars">
              <p class="bar-line">敌</p>
              <HpBar
                variant="enemy"
                :hp="enc.combat.enemy.hp"
                :hp-max="enc.combat.enemy.hpMax"
                :shake-key="enemyHpShakeKey(enc)"
              />
              <ActChargeBar
                v-if="liveFight(enc)"
                enemy
                :stunned="enemyActStunned(enc)"
                :fill="actChargeFill(enc.combat.enemy.spd, enc.combat.enemy.nextActAt, actNow)"
              />
              <template v-for="w in rosterFighters(enc)" :key="w.id">
                <p class="bar-line">
                  <WorkerAvatar
                    size="sm"
                    :race="rosterWorker(w.id)?.race"
                    :quality="rosterWorker(w.id)?.qualityTier"
                    :worker-id="w.id"
                  />
                  <span>{{ w.label }}</span>
                </p>
                <HpBar :hp="w.hp" :hp-max="w.hpMax" />
                <ActChargeBar
                  v-if="liveFight(enc)"
                  :fill="actChargeFill(w.spd, w.nextActAt, actNow)"
                />
              </template>
            </div>
          </template>
          <p
            v-if="marchCaption(enc)"
            class="march-line"
            :class="marchCaption(enc)!.phase"
          >
            {{ marchCaption(enc)!.label }} {{ formatRemainClock(marchCaption(enc)!.remainS) }}
            <i class="march-bar" aria-hidden="true"><b :style="{ width: `${Math.round(marchCaption(enc)!.progress * 100)}%` }" /></i>
          </p>
          <div v-if="cardRally(enc)" class="rally-bar">
            <span class="rally-status">{{ cardRally(enc)!.statusText }}</span>
            <div class="rally-acts">
              <button
                v-if="cardRally(enc)!.hasStationWorker"
                type="button"
                class="rally-btn force"
                @click.stop="game.forceMobilize(cardRally(enc)!.id)"
              >强征</button>
              <button
                type="button"
                class="rally-btn cancel"
                @click.stop="game.cancelMobilize(cardRally(enc)!.id)"
              >取消</button>
            </div>
          </div>
          <div class="row">
            <ActButton
              v-if="enemyCardButton(enc) === 'claimed'"
              :icon="BATTLEFIELD_ACTS.claimed.icon"
              :kind="BATTLEFIELD_ACTS.claimed.kind"
              :tone="BATTLEFIELD_ACTS.claimed.tone"
              disabled
            >{{ BATTLEFIELD_ACTS.claimed.label }}</ActButton>
            <template v-else-if="enemyCardButton(enc) === 'fighting'">
              <FightingMark v-if="liveFight(enc)" />
              <button
                v-if="liveFight(enc)"
                type="button"
                class="aid-btn warcry-btn"
                :class="{ active: warcryState(enc).active, ready: !warcryState(enc).active && warcryState(enc).cd === 0 }"
                :disabled="warcryState(enc).cd > 0"
                @click="game.triggerWarcry(enc.id)"
              ><PaintedIcon name="horn" /> {{ warcryState(enc).label }}</button>
              <button
                v-if="liveFight(enc)"
                type="button"
                class="aid-btn"
                :class="{ ready: combatAidState(enc).canUse, used: combatAidState(enc).used }"
                :title="combatAidState(enc).title"
                :disabled="!combatAidState(enc).canUse"
                @click="game.tossCombatPotion(enc.id)"
              >{{ combatAidState(enc).label }}</button>
              <ActButton
                v-if="canReinforceCombat(enc) && !cardRally(enc)"
                :icon="BATTLEFIELD_ACTS.reinforce.icon"
                :kind="BATTLEFIELD_ACTS.reinforce.kind"
                :tone="BATTLEFIELD_ACTS.reinforce.tone"
                :class="{ 'guide-flash': guideFlashEnemy(enc) && !pickOpen }"
                @click="openReinforce(i)"
              >{{ BATTLEFIELD_ACTS.reinforce.label }}</ActButton>
            </template>
            <ActButton
              v-else-if="enemyCardButton(enc) === 'chest'"
              :icon="BATTLEFIELD_ACTS.chest.icon"
              :kind="BATTLEFIELD_ACTS.chest.kind"
              :tone="BATTLEFIELD_ACTS.chest.tone"
              @click="game.claimDungeonChest(enc.id)"
            >{{ BATTLEFIELD_ACTS.chest.label }}</ActButton>
            <ActButton
              v-else-if="enemyCardButton(enc) === 'loot'"
              :icon="BATTLEFIELD_ACTS.loot.icon"
              :kind="BATTLEFIELD_ACTS.loot.kind"
              :tone="BATTLEFIELD_ACTS.loot.tone"
              :class="{ 'guide-flash': guideFlashEnemy(enc) && !pickOpen }"
              @click="game.claimLoot(i)"
            >{{ BATTLEFIELD_ACTS.loot.label }}</ActButton>
            <ActButton
              v-else-if="enemyCardButton(enc) === 'loseReinforce'"
              :icon="BATTLEFIELD_ACTS.reinforce.icon"
              :kind="BATTLEFIELD_ACTS.reinforce.kind"
              :tone="BATTLEFIELD_ACTS.reinforce.tone"
              :class="{ 'guide-flash': guideFlashEnemy(enc) && !pickOpen }"
              :disabled="!!cardRally(enc)"
              @click="openLoseReinforce(i)"
            >{{ BATTLEFIELD_ACTS.reinforce.label }}</ActButton>
            <span v-else class="act-hit" @click="!cardRally(enc) && warnConsumeShort(i)">
              <ActButton
                :icon="BATTLEFIELD_ACTS.start.icon"
                :kind="BATTLEFIELD_ACTS.start.kind"
                :tone="BATTLEFIELD_ACTS.start.tone"
                :class="{ 'guide-flash': guideFlashEnemy(enc) && !pickOpen && !cardRally(enc) }"
                :disabled="!!cardRally(enc) || consumeShort(i)"
                @click.stop="openPick(i)"
              >{{ BATTLEFIELD_ACTS.start.label }}</ActButton>
            </span>
          </div>
        </template>

        <template v-else>
          <header v-if="showCardHeader(enc)">
            <i v-if="!isBrief" class="sprite sprite-encounter" :class="spriteKind(enc.kind)" aria-hidden="true" />
            <div class="titles">
              <span v-if="cardKindTitle(enc)" class="kind">{{ cardKindTitle(enc) }}</span>
            </div>
          </header>
          <p class="label">{{ enc.label }}</p>
          <p v-if="timedLine(enc)" class="timed">{{ timedLine(enc) }}</p>
          <EncounterDealLines :encounter="enc" />

          <template v-if="enc.kind === 'blackMerchant'">
            <div class="row">
              <span class="act-hit" @click="warnConsumeShort(i)">
                <ActButton
                  :icon="enc.completed ? MARKET_DONE_ACT.deal.icon : MARKET_ACTS.buy.icon"
                  :kind="MARKET_ACTS.buy.kind"
                  :tone="MARKET_ACTS.buy.tone"
                  :cost="enc.completed ? undefined : `${enc.buyGold} 金`"
                  :disabled="enc.completed || consumeShort(i)"
                  @click.stop="game.buyMerchant(i)"
                >{{ enc.completed ? MARKET_DONE_ACT.deal.label : MARKET_ACTS.buy.label }}</ActButton>
              </span>
            </div>
          </template>

          <template v-else-if="enc.kind === 'passerby'">
            <div class="row">
              <span class="act-hit" @click="warnConsumeShort(i)">
                <ActButton
                  :icon="enc.completed ? MARKET_DONE_ACT.deal.icon : MARKET_ACTS.barter.icon"
                  :kind="MARKET_ACTS.barter.kind"
                  :tone="MARKET_ACTS.barter.tone"
                  :disabled="enc.completed || consumeShort(i)"
                  @click.stop="game.barter(i)"
                >{{ enc.completed ? MARKET_DONE_ACT.deal.label : MARKET_ACTS.barter.label }}</ActButton>
              </span>
            </div>
          </template>

          <template v-else-if="enc.kind === 'pawn'">
            <div class="row">
              <span class="act-hit" @click="warnConsumeShort(i)">
                <ActButton
                  :icon="enc.completed ? MARKET_DONE_ACT.deal.icon : MARKET_ACTS.pawn.icon"
                  :kind="MARKET_ACTS.pawn.kind"
                  :tone="MARKET_ACTS.pawn.tone"
                  :disabled="enc.completed || consumeShort(i)"
                  @click.stop="game.pawn(i)"
                >{{ enc.completed ? MARKET_DONE_ACT.deal.label : MARKET_ACTS.pawn.label }}</ActButton>
              </span>
            </div>
          </template>

          <template v-else-if="enc.kind === 'artisan'">
            <div class="row">
              <span class="act-hit" @click="warnConsumeShort(i)">
                <ActButton
                  :icon="enc.completed ? MARKET_DONE_ACT.artisan.icon : MARKET_ACTS.artisan.icon"
                  :kind="MARKET_ACTS.artisan.kind"
                  :tone="MARKET_ACTS.artisan.tone"
                  :disabled="enc.completed || consumeShort(i)"
                  @click.stop="game.submitArtisan(i)"
                >{{ enc.completed ? MARKET_DONE_ACT.artisan.label : MARKET_ACTS.artisan.label }}</ActButton>
              </span>
            </div>
          </template>

          <template v-else-if="enc.kind === 'bulkBuy'">
            <div class="row">
              <span class="act-hit" @click="warnConsumeShort(i)">
                <ActButton
                  :icon="enc.completed ? MARKET_DONE_ACT.deal.icon : MARKET_ACTS.bulk.icon"
                  :kind="MARKET_ACTS.bulk.kind"
                  :tone="MARKET_ACTS.bulk.tone"
                  :disabled="enc.completed || consumeShort(i)"
                  @click.stop="game.sellBulk(i)"
                >{{ enc.completed ? MARKET_DONE_ACT.deal.label : MARKET_ACTS.bulk.label }}</ActButton>
              </span>
            </div>
          </template>
        </template>
      </article>
    </div>

    <CombatPickSheet
      :open="pickOpen"
      :max="pickMax"
      :candidates="pickCandidates"
      :picked="picked"
      :runes="pickRunes"
      :mode="pickMode"
      :supply-blocked="pickCopy.costsSupply && pickIndex != null && consumeShort(pickIndex)"
      :confirm-icon="pickMode === 'start' ? BATTLEFIELD_ACTS.start.icon : BATTLEFIELD_ACTS.reinforce.icon"
      :confirm-tone="BATTLEFIELD_ACTS.start.tone"
      :guide-flash-confirm="guideFlashCombat && pickMode === 'start'"
      :guide-flash-recommend="guideFlashCombat && pickMode === 'start'"
      :guide-flash-rune="guideFlashRune"
      :note-text="guideFlashCombat && pickMode === 'start' ? GUIDE_WEAKNESS_PICK_TIP : ''"
      :slot-offset="pickSlotOffset"
      :recommend-label="pickRecommend"
      talent-scene="battlefield"
      @close="closePick"
      @confirm="confirmPick"
      @toggle="togglePick"
      @invite="inviteAssist"
      @supply-warn="pickIndex != null && warnConsumeShort(pickIndex)"
      @update:runes="pickRunes = $event"
    />
  </section>

  <Teleport to="body">
    <div
      v-if="affixHelpBubble"
      class="affix-bubble"
      data-dungeon-affix-bubble
      role="dialog"
      :aria-label="affixHelpBubble.title"
      :style="{ left: `${affixHelpPos.left}px`, top: `${affixHelpPos.top}px` }"
    >
      <b>{{ affixHelpBubble.title }}</b>
      <p>{{ affixHelpBubble.effect }}</p>
    </div>
  </Teleport>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 34px;
}

.title {
  margin: 0 auto 0 0;
  font-size: 20px;
}

.claim-all-btn {
  flex: 0 0 auto;
  white-space: nowrap;
  min-height: 32px;
  padding: 4px 8px;
  border-color: #2c7a24;
  background: linear-gradient(180deg, #52c044 0%, #318a26 100%);
  color: #fff;
  font-size: 12px;
  font-weight: 900;
  box-shadow: 0 2px 0 #1f5c18;
}

.codex-btn {
  flex: 0 0 auto;
  white-space: nowrap;
  min-height: 32px;
  padding: 4px 8px;
  font-size: 13px;
}

.aid-btn {
  flex: 0 0 auto;
  white-space: nowrap;
  min-height: 30px;
  padding: 4px 7px;
  border: 1.5px solid #c99d62;
  border-radius: 10px;
  background: #f9efd9;
  color: #5b3b18;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
}

.aid-btn.ready {
  border-color: #2f8530;
  background: linear-gradient(180deg, #4db847 0%, #2f8a2a 100%);
  color: #fff;
}

.aid-btn:disabled {
  opacity: 0.62;
}

.gold-stall {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1.5px solid #c99d55;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(255, 248, 228, 0.94), rgba(244, 228, 194, 0.92));
}

.stall-title {
  margin-right: auto;
  color: #5c3711;
  font-size: 12px;
  font-weight: 900;
}

.stall-btn {
  min-height: 29px;
  padding: 3px 9px;
  border: 1.5px solid #a8701a;
  border-radius: 999px;
  background: linear-gradient(180deg, #f8c654 0%, #d89220 100%);
  color: #2f1804;
  font-size: 11.5px;
  font-weight: 900;
}

.stall-btn:disabled {
  opacity: 0.55;
}

.board-nav {
  display: flex;
  align-items: stretch;
  flex-wrap: nowrap;
  gap: 8px;
}

.board-nav .sub {
  flex: 1 1 0;
  min-width: 0;
}

.board-nav .density {
  flex: 0 0 auto;
}

.board-nav :deep(.act.minor) {
  align-self: center;
}

.sub {
  display: flex;
  align-items: stretch;
  gap: 2px;
  padding: 3px;
  border: 2px solid var(--gold);
  border-radius: var(--radius-pill);
  background: var(--wood-face);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.sub button {
  position: relative;
  flex: 1 1 0;
  min-height: 32px;
  padding: 4px 10px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  box-shadow: none;
  color: var(--muted);
  font-family: var(--font-display);
  font-size: 14px;
  letter-spacing: 0.08em;
  opacity: 1;
  filter: none;
  position: relative;
}

.sub button.locked {
  filter: grayscale(1);
  opacity: 0.5;
}

.sub button .notice {
  position: absolute;
  top: 4px;
  right: 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px var(--wood-face);
}

.sub button .lock {
  position: absolute;
  top: 4px;
  right: 8px;
  width: 7px;
  height: 6px;
  border: 1.5px solid currentColor;
  border-radius: 1px;
}

.sub button .lock::before {
  content: '';
  position: absolute;
  left: 0;
  top: -5px;
  width: 5px;
  height: 4px;
  border: 1.5px solid currentColor;
  border-bottom: 0;
  border-radius: 4px 4px 0 0;
}

.sub button.unlock-pulse {
  animation: unlock-pulse 0.45s ease-in-out 3;
}

@keyframes unlock-pulse {
  50% {
    box-shadow: 0 0 0 4px rgba(240, 184, 58, 0.65);
  }
}

.sub button:hover:not(:disabled) {
  filter: none;
  background: rgba(255, 243, 196, 0.45);
}

.sub button:active:not(:disabled) {
  transform: none;
  box-shadow: none;
}

.sub button:focus-visible {
  outline: 2px solid var(--gold-deep);
  outline-offset: 1px;
}

.sub button.on,
.sub button.on:hover:not(:disabled),
.sub button.on:active:not(:disabled) {
  color: var(--ink);
  background: var(--tab-on);
  box-shadow: 0 2px 6px rgba(212, 160, 23, 0.32);
  opacity: 1;
  filter: none;
}

.sub.density button {
  flex: 0 0 auto;
  min-width: 40px;
  padding: 4px 12px;
}

.panel p,
.panel .title,
.hint,
.label,
.buff {
  margin: 0;
  line-height: 1.5;
}

.chapter-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 2px solid rgba(56, 33, 16, 0.58);
  border-radius: 13px;
  background: linear-gradient(180deg, rgba(64, 36, 14, 0.24), rgba(44, 24, 8, 0.16));
  box-shadow:
    inset 0 2px 5px rgba(32, 16, 4, 0.22),
    0 1px 0 rgba(255, 248, 228, 0.55);
}

.chapter-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.chapter {
  margin: 0;
  font-family: var(--font-display);
  font-size: 17px;
  font-weight: 400;
  letter-spacing: 0.08em;
  color: #341c08;
  text-shadow: 0 1px 0 rgba(255, 248, 224, 0.72);
}

.loot-bar {
  position: relative;
  height: 22px;
  overflow: hidden;
  border: 2px solid var(--gold-deep);
  border-radius: var(--radius-pill);
  background: linear-gradient(180deg, #2d1b0e 0%, #462b16 100%);
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.48),
    0 1px 0 rgba(255, 246, 218, 0.45);
}

.loot-bar .fill {
  display: block;
  height: 100%;
  background: var(--bar-fill-gold);
}

.loot-bar.ready .fill {
  background: var(--bar-sheen), linear-gradient(90deg, #ff9428, #d63222);
}

.loot-bar span {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: #fff8ea;
  text-shadow:
    0 1px 2px #1a0d04,
    0 0 4px rgba(26, 13, 4, 0.85);
}

.label {
  font-family: var(--font-body);
  font-weight: 800;
  color: #5c2c0c;
}

.timed {
  margin: 0;
  font-family: var(--font-mono);
  font-weight: 800;
  color: #c0392b;
}

.card .label,
.card .timed {
  font-size: 13px;
}

.buff {
  color: var(--moss-deep);
  font-weight: 700;
}

.board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.dungeon-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.25;
  color: var(--ink);
}

.affix-chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  min-height: 0;
  padding: 1px 6px;
  border: 1px solid var(--gold-deep);
  border-radius: 999px;
  background: var(--wood-lite);
  box-shadow: none;
  color: var(--ink);
  font-family: inherit;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  cursor: pointer;
}

.affix-chip :deep(.act-ico) {
  width: 12px;
  height: 12px;
}

.affix-chip:hover:not(:disabled),
.affix-chip:active:not(:disabled) {
  transform: none;
  box-shadow: none;
  filter: none;
}

.affix-chip[aria-pressed='true'] {
  background: var(--gold);
}

.affix-bubble {
  position: fixed;
  z-index: calc(var(--z-sheet) + 8);
  width: min(240px, calc(100vw - 16px));
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 2px solid var(--gold-deep);
  border-radius: 10px;
  background: var(--wood-face);
  box-shadow: 0 4px 0 var(--shadow);
  color: var(--ink);
}

.affix-bubble b {
  font-size: 13px;
}

.affix-bubble p {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  font-weight: 700;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  overflow: visible;
  background-image: var(--parchment-face);
  box-shadow:
    0 4px 0 var(--stroke-deep),
    0 6px 14px rgba(42, 22, 6, 0.24),
    inset 0 1.5px 0 rgba(255, 253, 244, 0.85);
}

.card.compact {
  gap: 6px;
  padding: 8px 10px;
}

.card header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card header .sprite-encounter {
  width: 58px;
  height: 76px;
  padding: 2px;
  border-radius: 12px;
  border: 1.5px solid rgba(98, 56, 20, 0.38);
  background-color: rgba(232, 194, 134, 0.36);
  box-shadow:
    inset 0 2px 4px rgba(52, 28, 8, 0.18),
    0 1px 0 rgba(255, 252, 240, 0.72);
}

.titles {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 5px;
  min-width: 0;
}

.kind {
  font-family: var(--font-display);
  font-size: 15px;
  letter-spacing: 0.06em;
  color: #3a1e08;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 4px;
  margin-right: 4px;
}

.tags i {
  font-style: normal;
  padding: 1px 7px;
  border: 1.5px solid var(--gold-deep);
  border-radius: 999px;
  background: var(--slot);
  color: var(--ink);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
}

.qmark {
  position: absolute;
  top: 7px;
  right: 7px;
  z-index: 2;
  min-width: 22px;
  padding: 1px 7px;
  border: 2px solid currentColor;
  border-radius: 999px;
  background: var(--plate);
  box-shadow: 0 1.5px 0 rgba(36, 20, 8, 0.25);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-align: center;
}

.card.q-gray {
  border-color: #9a8f7a;
}

.card.q-gray .qmark {
  color: #7a715f;
}

.card.q-green {
  border-color: #3e9a2a;
}

.card.q-green .qmark {
  color: #2f7a20;
  background: #e7f8d8;
}

.card.q-blue {
  border-color: #3a7ad9;
}

.card.q-blue .qmark {
  color: #1f56b0;
  background: #dcebff;
}

.card.q-purple {
  border-color: #8a4ecf;
}

.card.q-purple .qmark {
  color: #6b2fb0;
  background: #f0e2ff;
}

.card.q-orange {
  border-color: #e67a12;
}

.card.q-orange .qmark {
  color: #b85a08;
  background: #f0c48a;
}

.card.done {
  background: linear-gradient(#efe6c8, #e4d3a4);
  box-shadow: 0 3px 0 var(--stroke), inset 0 0 0 2px rgba(255, 246, 224, 0.35);
}

.card.done.q-green {
  background: linear-gradient(#e8f3d4, #d7e6b4);
}

.card.done.q-blue {
  background: linear-gradient(#dce8f8, #c5d6ee);
}

.card.done.q-purple {
  background: linear-gradient(#eadcf6, #d8c4ea);
}

.card.done.q-orange {
  background: linear-gradient(#f8e4c4, #efd09a);
}

.stamp {
  position: absolute;
  top: 42%;
  right: 18px;
  z-index: 2;
  padding: 6px 14px;
  border: 3px solid #c0392b;
  border-radius: 8px;
  color: #c0392b;
  background: rgba(255, 248, 238, 0.72);
  font-family: var(--font-display);
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  letter-spacing: 0.28em;
  pointer-events: none;
  transform: rotate(-18deg);
  box-shadow: inset 0 0 0 2px rgba(192, 57, 43, 0.35);
  animation: stamp-in var(--motion) ease;
}

@keyframes stamp-in {
  from {
    opacity: 0;
    transform: rotate(-18deg) scale(1.12);
  }
  to {
    opacity: 1;
    transform: rotate(-18deg) scale(1);
  }
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-family: var(--font-mono);
}

.march-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 4px 0;
  font-size: 12px;
  font-weight: 800;
}

.march-line .march-bar {
  flex: 1 1 48px;
  height: 4px;
  overflow: hidden;
  border-radius: 99px;
  background: rgba(90, 48, 16, 0.16);
}

.march-line .march-bar b {
  display: block;
  height: 100%;
}

.march-line.marchOut,
.march-line.marchHomeWin {
  color: #8a4e12;
}

.march-line.marchOut .march-bar b,
.march-line.marchHomeWin .march-bar b {
  background: var(--bar-fill-green);
}

.march-line.marchHomeLose {
  color: #243656;
}

.march-line.marchHomeLose .march-bar b {
  background: linear-gradient(90deg, #6d8fd4, #243656);
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.card .row button:not(.act) {
  font-size: 14px;
}

.card .row .act-hit {
  display: flex;
  flex: 1 1 100%;
  width: 100%;
}

.refresh {
  align-items: center;
}

.refresh-hint {
  margin: 0;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 14px;
}

.act-hit {
  display: inline-flex;
}

.act-hit > :disabled {
  pointer-events: none;
}

.hint {
  color: var(--muted);
  font-size: 14px;
}

.guide-note {
  margin: 0;
  color: var(--ink);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.45;
}

.weak {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  align-content: center;
  gap: 6px;
  margin: 0;
  font-size: 13px;
}

.shield {
  font-style: normal;
  padding: 1px 7px;
  border: 2px solid var(--gold-deep);
  border-radius: 999px;
  background: var(--wood-lite);
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.shield.broke {
  border-color: #c0392b;
  background: #f0c4a0;
  color: #c0392b;
  animation: stun-pulse 0.85s ease-in-out infinite;
}

.card.stunned {
  box-shadow: 0 3px 0 #c0392b, inset 0 0 0 2px #ffd0b8;
}

.card.stunned .bars {
  filter: saturate(0.7) brightness(0.92);
}

.card.stunned :deep(.hp) {
  outline: 2px solid #c0392b;
  outline-offset: 1px;
}

.stun-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  border-radius: inherit;
  background: rgba(192, 57, 43, 0.1);
  animation: stun-pulse 0.85s ease-in-out infinite;
}

.sprite.stunned {
  outline: 3px solid #c0392b;
  outline-offset: 2px;
  filter: saturate(0.45) brightness(0.82);
  animation: stun-pulse 0.85s ease-in-out infinite;
}

@keyframes stun-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.62;
  }
}

.weak :deep(.chip) {
  flex: none;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  min-width: 20px;
  min-height: 20px;
  max-width: 20px;
  max-height: 20px;
  aspect-ratio: 1;
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bar-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
}

.rally-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px 8px;
  border: 1.5px solid #d08418;
  border-radius: 8px;
  background: #fff5dc;
  color: #6e3a06;
  font-size: 12px;
  font-weight: 800;
}

.rally-acts {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: auto;
}

.rally-btn {
  padding: 2px 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.rally-btn.force {
  border: 1.5px solid #9c3d0c;
  background: linear-gradient(#f59f28, #d96b16);
  color: #fffaf0;
}

.rally-btn.cancel {
  border: 1.5px solid #8c7a64;
  background: #f5efe4;
  color: #4e3f2e;
}


@media (prefers-reduced-motion: reduce) {
  .stamp,
  .shield.broke,
  .stun-veil,
  .sprite.stunned {
    animation: none;
  }
}
/* 酋长战吼按钮 + 破盾闪震反馈 */
.aid-btn.warcry-btn.ready {
  border-color: #9e4208;
  background: linear-gradient(180deg, #ffcf4d 0%, #e07b18 100%);
  color: #3a1a04;
}
.aid-btn.warcry-btn.active {
  border-color: #a81e0a;
  background: linear-gradient(180deg, #ff8a3a 0%, #c82e18 100%);
  color: #fff8e2;
  box-shadow: 0 0 8px rgba(255, 118, 36, 0.65);
}
.card.stunned {
  animation: card-break-shake 0.36s ease-out;
}
.shield.broke {
  animation: shield-broke-pulse 0.9s ease-in-out infinite;
}
@keyframes card-break-shake {
  0% { transform: translateX(0); box-shadow: 0 0 0 0 rgba(255, 232, 128, 0.85); }
  25% { transform: translateX(-3px); box-shadow: 0 0 14px 2px rgba(255, 224, 102, 0.7); }
  55% { transform: translateX(3px); }
  80% { transform: translateX(-1.5px); }
  100% { transform: translateX(0); }
}
@keyframes shield-broke-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .card.stunned,
  .shield.broke {
    animation: none;
  }
}

.codex-btn.trial-btn.ready {
  border-color: #c46a10;
  box-shadow: 0 0 0 2px rgba(255, 198, 60, 0.55);
}
.gold-stall.pack-stall {
  margin-top: 6px;
}
</style>
