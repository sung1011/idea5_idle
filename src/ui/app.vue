<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { campDockCount, campDockTone } from '../sim/campDock'
import { unclaimedPveLootCount } from '../sim/combatAid'
import { hasClaimablePvpMilestone } from '../sim/pvpDailyMilestones'
import { playerDisplayName, type PlayerAvatarId } from '../sim/createSave'
import { guideFuseCue, guideQuestFlashId, isGuideQuestFlash } from '../sim/guideQuest'
import { xpToNextKnightLevel } from '../sim/knightLevel'
import { equippedMonsterFrame, equippedMonsterTitle } from '../sim/monsterCodex'
import { equippedRaceTitle } from '../sim/raceCodex'
import { bannerFrameOf, bannerLevelOf, treasureAssaultWarning } from '../sim/treasureMine'
import { appTabLockedTip, isAppTabUnlocked, isModuleUnlocked, moduleNoticeOn } from '../sim/moduleUnlock'
import { mainlineStepOf } from '../sim/mainlineQuest'
import { APP_TABS, appTab, selectAppTab } from './appNav'
import { bgTheme } from './bgTheme'
import { campSheetOpen, toggleCampSheet } from './campDockNav'
import { guideExploreCue } from './guideExploreCue'
import { guideCampOpenRequest, guideCampSheetOpen, takeGuideCampOpenRequest } from './guideQuestNav'
import { mainlineTab } from './mainlineTabs'
import { dockStationHp, showDockStationHp } from './dockStationHp'
import { shouldShowAddToHomeBubble, type AddToHomeGuide } from './addToHome'
import { addToHomeChoiceNow, addToHomeDismissedNow, markAddToHomeDismissed, requestAddToHome, startAddToHomeWatch } from './addToHomeState'
import { dismissUpdateBubble, refreshToNewVersion, startAppUpdateSchedule, updateBubble, updateReady } from './appUpdateState'
import AddToHomeBubble from './addToHomeBubble.vue'
import AppUpdateBubble from './appUpdateBubble.vue'
import { useGameStore } from './gameStore'
import WorkersPanelV2 from './workersPanelV2.vue'
import WorkshopActivityBar from './workshopActivityBar.vue'
import FloatTips from './floatTips.vue'
import GuideQuestFloat from './guideQuestFloat.vue'
import { formatHudGrouped } from './formatHud'
import {
  hudChipAriaLabel,
  hudChipDetail,
  hudChipGrouped,
  hudChipTone,
  listHudChips,
  type HudChipId,
} from './hudResource'
import { knightXpPop, knightXpPopToken } from './knightXpToast'
import PlayerAvatar from './playerAvatar.vue'
import UiIcon from './uiIcon.vue'
import { pushFloatTip } from './floatTips'

const CampSheet = defineAsyncComponent(() => import('./campSheet.vue'))
const EncounterPanel = defineAsyncComponent(() => import('./encounterPanel.vue'))
const PvpPanel = defineAsyncComponent(() => import('./pvpPanel.vue'))
const TechPanel = defineAsyncComponent(() => import('./techPanel.vue'))
const MessagePanel = defineAsyncComponent(() => import('./messagePanel.vue'))
const SettingsPanel = defineAsyncComponent(() => import('./settingsPanel.vue'))
const HudResourceSheet = defineAsyncComponent(() => import('./hudResourceSheet.vue'))
const KnightLevelSheet = defineAsyncComponent(() => import('./knightLevelSheet.vue'))
const PlayerProfileSheet = defineAsyncComponent(() => import('./playerProfileSheet.vue'))

const game = useGameStore()
let stopAppUpdate: (() => void) | null = null
let stopAddToHome: (() => void) | null = null
const tab = appTab
const mailOpen = ref(false)
const settingsOpen = ref(false)
const settingsBtn = ref<HTMLButtonElement | null>(null)
const addToHomeFollow = ref<AddToHomeGuide | null>(null)
const addToHomeBubbleOn = computed(() =>
  shouldShowAddToHomeBubble({
    choice: addToHomeChoiceNow.value,
    dismissed: addToHomeDismissedNow.value,
    guideQuestStep: game.save.guideQuestStep,
    combatStep: mainlineStepOf('combat'),
  }),
)
const resourceOpen = ref<HudChipId | null>(null)
const knightOpen = ref(false)
const knightBtn = ref<HTMLButtonElement | null>(null)
const xpText = ref(0)
const xpStyle = ref<{ left: string; top: string }>({ left: '0px', top: '0px' })
const knightJump = ref(false)
let xpTimer = 0
let jumpTimer = 0
const profileOpen = ref(false)
const playerName = computed(() => playerDisplayName(game.save.playerName))
const playerTitle = computed(() => {
  const titles = [equippedMonsterTitle(game.save), equippedRaceTitle(game.save)].filter(
    (row): row is string => !!row,
  )
  return titles.length ? titles.join(' · ') : null
})
const bannerFrame = computed(() => equippedMonsterFrame(game.save) ?? bannerFrameOf(bannerLevelOf(game.save)))
const assaultAlert = computed(
  () => isModuleUnlocked(game.save, 'treasure') && treasureAssaultWarning(game.save),
)
const chips = computed(() => listHudChips(game.save))
const resourceChips = computed(() => chips.value.filter((chip) => chip.id !== 'knight'))
const knightLevel = computed(() => (Number.isFinite(game.save.knightLevel) ? Math.max(0, Math.floor(game.save.knightLevel)) : 1))
const knightXp = computed(() => (Number.isFinite(game.save.knightXp) ? Math.max(0, Math.floor(game.save.knightXp)) : 0))
const knightNeed = computed(() => xpToNextKnightLevel(knightLevel.value))
const knightXpPct = computed(() => {
  const need = knightNeed.value
  if (need <= 0) return '0%'
  return `${Math.min(100, (knightXp.value / need) * 100).toFixed(2)}%`
})
const knightXpLabel = computed(() => `${formatHudGrouped(knightXp.value)} / ${formatHudGrouped(knightNeed.value)}`)
const stationHp = computed(() => dockStationHp(game.save))
const showStationHp = computed(() => showDockStationHp(tab.value))
const dockLead = APP_TABS.slice(0, 2)
const dockTail = APP_TABS.slice(2)
const campCount = computed(() => campDockCount(game.save))
const campTone = computed(() => campDockTone(game.save))
const pveLootCount = computed(() => unclaimedPveLootCount(game.save))
const campCue = computed(() => guideFuseCue(game.save, guideCampSheetOpen.value))
const campButtonFlash = computed(() => {
  if (campCue.value === 'openCamp') return true
  if (campCue.value === 'wait' && !campSheetOpen.value) return true
  if (campSheetOpen.value) return false
  if (
    isGuideQuestFlash(game.save, 'potionInstall') ||
    isGuideQuestFlash(game.save, 'potionUse') ||
    isGuideQuestFlash(game.save, 'slotsFull')
  )
    return true
  return isGuideQuestFlash(game.save, 'recruit') || campCue.value === 'recruit'
})
const exploreCue = computed(() =>
  guideExploreCue(isGuideQuestFlash(game.save, 'explore'), tab.value === 'encounters', mainlineTab.value),
)
const guideActive = computed(() => guideQuestFlashId(game.save) != null)
const dockGuideRaised = ref(false)
const fingerOn = ref(false)
const fingerLeft = ref('0px')
const fingerTop = ref('0px')
let guideTimer = 0

function syncGuideChrome() {
  if (!guideActive.value) {
    dockGuideRaised.value = false
    fingerOn.value = false
    return
  }
  const nodes = document.querySelectorAll<HTMLElement>('.guide-flash')
  for (const node of nodes) {
    const rect = node.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) continue
    dockGuideRaised.value = node.closest('.dock') != null
    fingerLeft.value = `${Math.round(rect.left + rect.width * 0.62)}px`
    fingerTop.value = `${Math.round(rect.top + rect.height * 0.42)}px`
    fingerOn.value = true
    return
  }
  dockGuideRaised.value = false
  fingerOn.value = false
}
const resourceDetail = computed(() => (resourceOpen.value ? hudChipDetail(game.save, resourceOpen.value) : null))

function openRequestedCamp() {
  if (!takeGuideCampOpenRequest()) return
  campSheetOpen.value = true
}

onMounted(() => {
  game.startClock()
  stopAppUpdate = startAppUpdateSchedule()
  stopAddToHome = startAddToHomeWatch()
  openRequestedCamp()
  syncGuideChrome()
  window.addEventListener('resize', syncGuideChrome)
  guideTimer = window.setInterval(syncGuideChrome, 200)
})

onUnmounted(() => {
  game.stopClock()
  stopAppUpdate?.()
  stopAppUpdate = null
  stopAddToHome?.()
  stopAddToHome = null
  window.removeEventListener('resize', syncGuideChrome)
  window.clearInterval(guideTimer)
})

watch([guideActive, tab, exploreCue, campButtonFlash], () => {
  void nextTick(syncGuideChrome)
})

function placeXpPop() {
  const el = knightBtn.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  xpStyle.value = { left: `${rect.right + 6}px`, top: `${rect.top + rect.height / 2}px` }
}

function onChip(id: HudChipId) {
  if (id === 'knight') {
    knightOpen.value = true
    return
  }
  resourceOpen.value = id
}

function confirmProfile(payload: { name: string; avatarId: PlayerAvatarId }) {
  game.setPlayerProfile(payload.name, payload.avatarId)
  profileOpen.value = false
}

function tabLocked(id: (typeof APP_TABS)[number]['id']) {
  return !isAppTabUnlocked(game.save, id)
}

function dockNotice(id: (typeof APP_TABS)[number]['id']) {
  if (tabLocked(id)) return false
  if (id === 'tech') return moduleNoticeOn(game.save, 'tech')
  if (id === 'pvp') {
    return (
      moduleNoticeOn(game.save, 'herb') ||
      moduleNoticeOn(game.save, 'beast') ||
      moduleNoticeOn(game.save, 'treasure') ||
      hasClaimablePvpMilestone(game.save)
    )
  }
  return false
}

function onDock(id: (typeof APP_TABS)[number]['id']) {
  if (tabLocked(id)) {
    if (id === 'tech' || id === 'pvp') pushFloatTip(appTabLockedTip(game.save, id), 'err')
    return
  }
  selectAppTab(id)
  if (id === 'tech') game.markModuleSeen('tech')
}

function onCamp() {
  toggleCampSheet()
}

function closeAddToHomeBubble() {
  markAddToHomeDismissed()
  addToHomeFollow.value = null
}

async function onAddToHomeBubble() {
  markAddToHomeDismissed()
  const choice = addToHomeChoiceNow.value
  if (choice === 'ios' || choice === 'external') addToHomeFollow.value = choice
  const result = await requestAddToHome()
  if (addToHomeChoiceNow.value === 'hidden') {
    addToHomeFollow.value = null
    return
  }
  if (result === 'ios' || result === 'external' || result === 'wait') addToHomeFollow.value = result
  else addToHomeFollow.value = null
}

watch(knightXpPopToken, () => {
  if (knightXpPop.value <= 0) return
  xpText.value = knightXpPop.value
  placeXpPop()
  window.clearTimeout(xpTimer)
  xpTimer = window.setTimeout(() => {
    xpText.value = 0
  }, 1100)
})

watch(
  () => game.save.knightLevel,
  (next, prev) => {
    if (prev == null || next === prev) return
    knightJump.value = true
    window.clearTimeout(jumpTimer)
    jumpTimer = window.setTimeout(() => {
      knightJump.value = false
    }, 480)
  },
)

watch(
  () => [tab.value, game.save.knightLevel, (game.save.openedModules ?? []).join(',')] as const,
  () => {
    if (!isAppTabUnlocked(game.save, tab.value)) selectAppTab('workshop')
  },
  { immediate: true },
)

watch(
  campSheetOpen,
  (open) => {
    guideCampSheetOpen.value = open
  },
  { immediate: true },
)

watch(guideCampOpenRequest, openRequestedCamp)

watch(addToHomeChoiceNow, (choice) => {
  if (choice === 'hidden') addToHomeFollow.value = null
})
</script>

<template>
  <div class="shell" :class="`theme-${bgTheme}`">
    <header class="hud" aria-label="资源">
      <div class="chief">
        <button type="button" class="player" aria-label="酋长等级" @click="knightOpen = true">
          <span class="chief-face" :class="{ 'knight-jump': knightJump }">
            <PlayerAvatar :id="game.save.playerAvatarId" :frame="bannerFrame" />
            <span class="lv-badge">Lv{{ knightLevel }}</span>
          </span>
        </button>
        <button type="button" class="player-name" :aria-label="`玩家 ${playerName}`" @click="profileOpen = true">
          {{ playerName }}
          <i v-if="playerTitle" class="player-title">{{ playerTitle }}</i>
        </button>
      </div>
      <div class="hud-stack">
        <div class="resources">
          <button
            v-for="chip in resourceChips"
            :key="chip.id"
            type="button"
            class="chip"
            :class="`tone-${hudChipTone(chip.id)}`"
            :aria-label="hudChipAriaLabel(game.save, chip)"
            @click="onChip(chip.id)"
          >
            <i v-if="chip.id === 'gold'" class="sprite sprite-res gold" aria-hidden="true" />
            <i v-else-if="chip.id === 'diamonds'" class="sprite sprite-res diamonds" aria-hidden="true" />
            <i v-else-if="chip.id === 'workers'" class="sprite sprite-res workers" aria-hidden="true" />
            <i v-else class="mark" aria-hidden="true">{{ chip.name.slice(0, 1) }}</i>
            <span class="qty">{{ hudChipGrouped(game.save, chip.id) }}</span>
          </button>
        </div>
        <button
          ref="knightBtn"
          type="button"
          class="xp-meter"
          :aria-label="`酋长经验 ${knightXpLabel}`"
          @click="knightOpen = true"
        >
          <span class="xp-track">
            <i class="xp-fill" :style="{ width: knightXpPct }" />
          </span>
        </button>
      </div>
      <i v-if="xpText" class="xp-pop" :style="xpStyle">+{{ xpText }} 经验</i>
      <div class="hud-actions">
        <button
          type="button"
          class="icon-btn"
          :class="{ unread: game.unread }"
          aria-label="消息"
          @click="mailOpen = true"
        >
          <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Zm1.7.5 6.7 4.3c.37.24.83.24 1.2 0L19.3 7H4.7Zm14.8 1.3-6.4 4.1a2.7 2.7 0 0 1-2.8 0L4.5 8.8V17h15V8.8Z"
            />
          </svg>
          <i v-if="game.unread" class="dot" />
        </button>
        <button
          ref="settingsBtn"
          type="button"
          class="icon-btn"
          :class="{ unread: updateReady }"
          :aria-label="updateReady ? '设置，有新版本' : '设置'"
          @click="settingsOpen = true"
        >
          <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M19.1 12.7a7.4 7.4 0 0 0 .1-1.4 7.4 7.4 0 0 0-.1-1.4l2-1.6a.5.5 0 0 0 .1-.6l-1.9-3.3a.5.5 0 0 0-.6-.2l-2.4 1a7 7 0 0 0-2.4-1.4l-.4-2.5a.5.5 0 0 0-.5-.4h-3.8a.5.5 0 0 0-.5.4l-.4 2.5a7 7 0 0 0-2.4 1.4l-2.4-1a.5.5 0 0 0-.6.2L2.7 7.7a.5.5 0 0 0 .1.6l2 1.6a7.4 7.4 0 0 0-.1 1.4 7.4 7.4 0 0 0 .1 1.4l-2 1.6a.5.5 0 0 0-.1.6l1.9 3.3a.5.5 0 0 0 .6.2l2.4-1a7 7 0 0 0 2.4 1.4l.4 2.5a.5.5 0 0 0 .5.4h3.8a.5.5 0 0 0 .5-.4l.4-2.5a7 7 0 0 0 2.4-1.4l2.4 1a.5.5 0 0 0 .6-.2l1.9-3.3a.5.5 0 0 0-.1-.6Zm-7.1 2.1A2.8 2.8 0 1 1 14.8 12 2.8 2.8 0 0 1 12 14.8Z"
            />
          </svg>
          <i v-if="updateReady" class="dot" />
        </button>
      </div>
    </header>

    <AppUpdateBubble
      v-if="updateBubble && !settingsOpen"
      :version="updateBubble.version"
      :lines="updateBubble.lines"
      :gap="updateBubble.gap"
      :anchor="settingsBtn"
      @close="dismissUpdateBubble"
      @refresh="refreshToNewVersion"
    />
    <AddToHomeBubble
      v-if="!updateBubble && !settingsOpen && (addToHomeBubbleOn || addToHomeFollow)"
      :anchor="settingsBtn"
      :guide="addToHomeFollow"
      @close="closeAddToHomeBubble"
      @add="onAddToHomeBubble"
    />

    <main class="page" :class="tab">
      <WorkshopActivityBar v-if="tab === 'workshop'" />
      <WorkersPanelV2 v-if="tab === 'workshop'" />
      <EncounterPanel v-else-if="tab === 'encounters'" />
      <PvpPanel v-else-if="tab === 'pvp'" />
      <TechPanel v-else />
    </main>

    <nav class="dock" :class="{ 'guide-raised': dockGuideRaised }" role="tablist" aria-label="主界面页签">
      <div v-if="showStationHp" class="dock-hp" aria-hidden="true">
        <i v-for="cell in stationHp" :key="cell.stationId" class="cell" :class="{ empty: cell.empty }">
          <b
            v-if="!cell.empty"
            class="fill"
            :class="cell.tone"
            :style="{ width: `${(cell.fill * 100).toFixed(2)}%` }"
          />
        </i>
      </div>
      <div class="dock-tabs">
        <button
          v-for="t in dockLead"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          :class="{
            on: tab === t.id,
            locked: tabLocked(t.id),
            'guide-flash': exploreCue === 'dock' && t.id === 'encounters',
          }"
          @click="onDock(t.id)"
        >
          <UiIcon :name="t.id" />
          <span>{{ t.label }}</span>
          <i v-if="tabLocked(t.id)" class="lock" aria-hidden="true" />
          <b v-else-if="t.id === 'encounters' && pveLootCount > 0" class="loot-badge">领{{ pveLootCount }}</b>
          <i v-else-if="dockNotice(t.id)" class="notice" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="camp-fab"
          :class="[campTone, { 'guide-flash': campButtonFlash, open: campSheetOpen }]"
          :aria-pressed="campSheetOpen"
          :aria-label="campTone === 'blocked' ? '营地，堵队' : campTone === 'ready' ? `营地，可派 ${campCount}` : '营地'"
          @click="onCamp"
        >
          <b v-if="campTone === 'blocked'" class="camp-mark">堵</b>
          <b v-else-if="campTone === 'ready'" class="camp-num">{{ campCount }}</b>
          <UiIcon v-else name="workers" />
          <span>营地</span>
        </button>
        <button
          v-for="t in dockTail"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="tab === t.id"
          :class="{
            on: tab === t.id,
            locked: tabLocked(t.id),
          }"
          @click="onDock(t.id)"
        >
          <UiIcon :name="t.id" />
          <span>{{ t.label }}</span>
          <i v-if="tabLocked(t.id)" class="lock" aria-hidden="true" />
          <i v-else-if="dockNotice(t.id) || (t.id === 'pvp' && assaultAlert)" class="notice" />
        </button>
      </div>
    </nav>

    <CampSheet v-if="campSheetOpen" />

    <GuideQuestFloat :workshop="tab === 'workshop'" />
    <MessagePanel v-if="mailOpen" @close="mailOpen = false" />
    <SettingsPanel v-if="settingsOpen" @close="settingsOpen = false" />
    <KnightLevelSheet v-if="knightOpen" @close="knightOpen = false" />
    <HudResourceSheet v-if="resourceDetail" :detail="resourceDetail" @close="resourceOpen = null" />
    <PlayerProfileSheet
      v-if="profileOpen"
      :name="game.save.playerName"
      :avatar-id="game.save.playerAvatarId"
      :title-text="playerTitle"
      @close="profileOpen = false"
      @confirm="confirmProfile"
    />
    <FloatTips />
    <div v-if="fingerOn" class="guide-finger" :style="{ left: fingerLeft, top: fingerTop }" aria-hidden="true"><PaintedIcon name="pointer" /></div>
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 480px;
  height: 100dvh;
  margin: 0 auto;
  overflow: hidden;
  padding-top: env(safe-area-inset-top);
  background-image:
    linear-gradient(180deg, rgba(42, 18, 8, 0.74) 0%, rgba(42, 18, 8, 0.16) 15%, rgba(36, 16, 8, 0.08) 72%, rgba(22, 10, 4, 0.62) 100%),
    url('../assets/backgrounds/canyon.webp');
  background-size: cover;
  background-position: center top;
  background-repeat: no-repeat;
  box-shadow: 0 0 48px rgba(0, 0, 0, 0.65);
}

.shell.theme-forge {
  background-image:
    linear-gradient(180deg, rgba(22, 12, 6, 0.56) 0%, rgba(22, 12, 6, 0.08) 20%, rgba(20, 11, 6, 0.14) 74%, rgba(14, 8, 4, 0.64) 100%),
    url('../assets/backgrounds/forge.webp');
}

.shell.theme-starlight {
  background-image:
    linear-gradient(180deg, rgba(12, 16, 38, 0.54) 0%, rgba(14, 18, 42, 0.08) 22%, rgba(14, 18, 38, 0.16) 76%, rgba(8, 10, 22, 0.66) 100%),
    url('../assets/backgrounds/starlight.webp');
}

.shell.theme-basalt {
  background-image:
    linear-gradient(180deg, rgba(18, 14, 12, 0.44) 0%, rgba(18, 14, 12, 0.04) 22%, rgba(18, 14, 12, 0.08) 78%, rgba(12, 9, 8, 0.56) 100%),
    url('../assets/backgrounds/basalt.webp');
}

.hud {
  position: sticky;
  top: 0;
  z-index: var(--z-hud);
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 8px 5px;
  background: var(--hud-canopy);
  border: none;
  box-shadow: none;
}

.chief {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  align-self: stretch;
  flex: 0 0 auto;
  gap: 3px;
  width: 56px;
}

.player,
.player-name,
.xp-meter,
.resources > .chip {
  border: none;
  background: transparent;
  box-shadow: none;
}

.player,
.player-name,
.xp-meter {
  min-height: 0;
  padding: 0;
}

.player:active:not(:disabled),
.player-name:active:not(:disabled),
.xp-meter:active:not(:disabled),
.resources > .chip:active:not(:disabled) {
  transform: none;
  box-shadow: none;
  filter: brightness(1.06);
}

.chief-face {
  position: relative;
  display: grid;
  flex: 0 0 auto;
  width: 46px;
  height: 46px;
}

.chief-face :deep(.face) {
  width: 46px;
  height: 46px;
  border-width: 3.5px;
  border-color: #dfbc7e;
  box-shadow:
    0 0 0 2.5px #382110,
    0 3px 6px rgba(0, 0, 0, 0.45),
    inset 0 0 0 2px rgba(255, 250, 234, 0.62);
}

.chief-face :deep(.face svg) {
  width: 28px;
  height: 28px;
  filter: drop-shadow(0 1px 1px rgba(28, 14, 4, 0.45));
}

.chief-face :deep(.face::after) {
  inset: -8px;
  background:
    radial-gradient(circle at 50% 0, #fbf5e8 0 4.2px, #382110 4.4px 5.8px, transparent 6.3px),
    radial-gradient(circle at 0 50%, #fbf5e8 0 4.2px, #382110 4.4px 5.8px, transparent 6.3px),
    radial-gradient(circle at 100% 50%, #fbf5e8 0 4.2px, #382110 4.4px 5.8px, transparent 6.3px);
}

.lv-badge {
  position: absolute;
  right: -7px;
  bottom: -2px;
  z-index: 3;
  display: grid;
  place-items: center;
  min-width: 27px;
  height: 27px;
  padding: 4px 3px 5px;
  border: none;
  border-radius: 0;
  background: linear-gradient(180deg, #fff0ba 0%, #eab856 48%, #a86620 100%);
  clip-path: polygon(50% 0%, 100% 16%, 86% 64%, 50% 100%, 14% 64%, 0 16%);
  color: #fffaf0;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  text-align: center;
  text-shadow:
    0 1px 0 #382110,
    0 -1px 0 #382110,
    1px 0 0 #382110,
    -1px 0 0 #382110;
  pointer-events: none;
  filter: drop-shadow(0 1.5px 0 #382110);
}

.player-name {
  position: relative;
  z-index: 4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 58px;
  margin-top: 1px;
  padding: 1px 5px;
  border: 1px solid rgba(232, 188, 112, 0.5);
  border-radius: 999px;
  background: rgba(28, 16, 8, 0.72);
  color: #fff8e6;
  font-size: 9px;
  font-weight: 800;
  line-height: 1.25;
  text-shadow: 0 1px 1px #140c04;
}

.player-title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 8px;
  font-style: normal;
  font-weight: 700;
  color: #ffe27a;
}

.hud-stack {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
}

.xp-meter {
  position: relative;
  display: flex;
  align-items: center;
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  height: 10px;
  padding: 0 8px;
  border: 2px solid #382110;
  border-radius: 999px;
  background: linear-gradient(180deg, #4a2f17, #1e120a);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.4),
    inset 0 1px 2px rgba(0, 0, 0, 0.55);
  overflow: visible;
}

.xp-meter::before,
.xp-meter::after {
  content: '';
  position: absolute;
  top: 50%;
  width: 12px;
  height: 8px;
  transform: translateY(-50%);
  z-index: 2;
  pointer-events: none;
  background:
    radial-gradient(circle at 3px 50%, #fbf5e8 0 2.5px, #382110 2.7px 3.5px, transparent 4px),
    radial-gradient(circle at 9px 50%, #fbf5e8 0 2.5px, #382110 2.7px 3.5px, transparent 4px);
}

.xp-meter::before {
  left: -2px;
}

.xp-meter::after {
  right: -2px;
}

.xp-track {
  position: relative;
  flex: 1 1 auto;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: #160d08;
}

.xp-fill {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  border-radius: inherit;
  background: linear-gradient(180deg, #eaff8c 0%, #74dc36 46%, #289e22 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.resources > .chip .qty {
  color: #fffaf0;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  text-shadow:
    0 1px 0 #180e06,
    0 -1px 0 #180e06,
    1px 0 0 #180e06,
    -1px 0 0 #180e06,
    0 2px 3px rgba(0, 0, 0, 0.55);
}

.resources {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 3px;
  width: 100%;
  min-width: 0;
  padding: 2px 1px 2px 10px;
  overflow-x: auto;
  overflow-y: visible;
  scrollbar-width: none;
}

.resources::-webkit-scrollbar {
  display: none;
}

.resources > .chip {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  max-width: 100%;
  height: 23px;
  min-height: 23px;
  margin-left: 6px;
  padding: 0 5px 0 12px;
  gap: 0;
  border: 2px solid #eab832;
  border-radius: 999px;
  background: linear-gradient(180deg, #3c2716 0%, #1d120a 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 240, 200, 0.22),
    0 2px 4px rgba(0, 0, 0, 0.42);
  font-size: clamp(9.5px, 2.6vw, 11.5px);
}

.resources > .chip.tone-gold {
  border-color: #f0bc2e;
}

.resources > .chip.tone-gem {
  border-color: #c864ff;
}

.resources > .chip.tone-grass {
  border-color: #5dcc3a;
}

.resources > .chip.tone-worker {
  border-color: #e48e3c;
}

.resources > .chip.tone-ore {
  border-color: #d08a4a;
}

.resources > .chip.tone-food {
  border-color: #e25a3a;
}

.resources > .chip.tone-potion {
  border-color: #4ec8d8;
}

.resources > .chip.tone-rune {
  border-color: #6aa4ff;
}

.resources > .chip.tone-wood {
  border-color: #c4924a;
}

.resources > .chip.tone-steel {
  border-color: #c8d0dc;
}

.resources > .chip.tone-beast {
  border-color: #f0e2c0;
}

.resources > .chip.tone-crystal {
  border-color: #7ee0ff;
}

.resources > .chip.tone-hunt {
  border-color: #e24a4a;
}

.resources > .chip.tone-paper {
  border-color: #f0d090;
}

.resources > .chip.tone-misc {
  border-color: #e0c080;
}

.resources > .chip .qty {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.resources > .chip .sprite-res,
.resources > .chip .mark {
  position: absolute;
  left: -11px;
  top: 50%;
  width: 24px;
  height: 24px;
  transform: translateY(-50%);
  filter: drop-shadow(0 1.5px 2px rgba(12, 6, 2, 0.65));
}

.resources > .chip .mark {
  display: grid;
  place-items: center;
  border: 2px solid currentColor;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, #5a3e24, #24180f 70%);
  color: #fff6e0;
  font-size: 11px;
  font-style: normal;
  font-weight: 900;
}

.chief-face.knight-jump {
  animation: knight-level-jump 0.42s ease;
}

.xp-pop {
  position: fixed;
  z-index: calc(var(--z-hud) + 2);
  margin: 0;
  font-style: normal;
  font-weight: 800;
  font-size: 13px;
  color: #ffe27a;
  text-shadow: 0 1px 2px #1a1008;
  pointer-events: none;
  animation: knight-xp-pop 1.05s ease-out forwards;
}

@keyframes knight-level-jump {
  0% {
    transform: scale(1);
  }
  35% {
    transform: scale(1.28);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes knight-xp-pop {
  0% {
    opacity: 0;
    transform: translateY(6px);
  }
  18% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-16px);
  }
}

.resources > .chip:hover:not(:disabled) {
  filter: brightness(1.06);
}

.glyph {
  width: 17px;
  height: 17px;
  flex: 0 0 auto;
  color: var(--ink);
}

.hud-actions {
  display: flex;
  align-items: center;
  align-self: center;
  gap: 4px;
  flex: 0 0 auto;
  margin-left: auto;
}

.icon-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  min-width: 34px;
  min-height: 34px;
  padding: 0;
  border-radius: 50%;
  background: var(--plaque-face);
  box-shadow:
    0 2.5px 0 var(--stroke-deep),
    0 4px 8px rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 252, 236, 0.72);
}

.dot {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px var(--plate);
}

.page {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  padding: 6px 8px 6px;
}

.page > * {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  animation: page-in var(--motion) ease;
}

@keyframes page-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.page.workshop > *,
.page.workers > * {
  overflow: hidden;
}

.page.workshop > .activity-bar {
  flex: 0 0 52px;
  height: 52px;
  overflow: hidden;
}

.dock {
  position: relative;
  z-index: var(--z-dock);
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 0 0 auto;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: visible;
  padding: var(--dock-pad-y) 8px calc(var(--dock-pad-y) + env(safe-area-inset-bottom, 0px));
  background:
    var(--paper-grain),
    linear-gradient(180deg, #eec682 0%, #d49648 52%, #b07028 100%);
  background-blend-mode: multiply, normal;
  border-top: var(--border) solid var(--gold);
  box-shadow:
    0 -2px 0 var(--gold-deep),
    0 -8px 20px rgba(8, 22, 10, 0.42),
    inset 0 1.5px 0 rgba(255, 248, 228, 0.65);
}

.dock.guide-raised {
  z-index: calc(var(--z-guide-dim) + 2);
}

.dock-hp {
  display: flex;
  gap: 3px;
  height: 5px;
  width: 100%;
  min-width: 0;
  pointer-events: none;
}

.dock-hp .cell {
  flex: 1 1 0;
  min-width: 0;
  height: 5px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--bar-track-face);
}

.dock-hp .cell.empty {
  background: repeating-linear-gradient(-45deg, #9a9488 0 2px, #d4cfc4 2px 4px);
  box-shadow: inset 0 0 0 1px #c43a2a;
}

.dock-hp .fill {
  display: block;
  height: 100%;
  max-width: 100%;
  background: linear-gradient(90deg, #e0b020, #a8700c);
}

.dock-hp .fill.full {
  background: linear-gradient(90deg, #c6ff6a, #2fbf32);
}

.dock-hp .fill.low {
  background: linear-gradient(90deg, #d04a38, #a02820);
}

.dock-tabs {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  width: 100%;
  min-width: 0;
  overflow: visible;
}

.dock button {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 1 1 0;
  min-width: 0;
  min-height: var(--dock-item-min-h);
  padding: 4px 2px;
  border-radius: 13px;
  background: var(--parchment-face);
  box-shadow:
    0 3px 0 var(--stroke-deep),
    inset 0 1.5px 0 rgba(255, 252, 240, 0.78);
  font-family: var(--font-display);
  font-size: 12px;
  letter-spacing: 0.04em;
}

.dock button.locked {
  filter: grayscale(1);
  opacity: 0.55;
}

.dock button .lock {
  position: absolute;
  top: 4px;
  right: 8px;
  width: 8px;
  height: 8px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
}

.dock button .lock::before {
  content: '';
  position: absolute;
  left: 1px;
  top: -5px;
  width: 4px;
  height: 4px;
  border: 1.5px solid currentColor;
  border-bottom: 0;
  border-radius: 4px 4px 0 0;
}

.dock button .notice {
  position: absolute;
  top: 4px;
  right: 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px var(--plate);
}

.dock button .loot-badge {
  position: absolute;
  top: -5px;
  right: 4px;
  padding: 1px 5px;
  border: 1.5px solid #fff8e2;
  border-radius: 999px;
  background: linear-gradient(180deg, #52c43a 0%, #2b8a1e 100%);
  color: #fff;
  font-size: 10px;
  font-weight: 900;
  line-height: 1.25;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.38);
  animation: loot-badge-hop 1.6s ease-in-out infinite;
}
@keyframes loot-badge-hop {
  0%, 72%, 100% { transform: translateY(0); }
  84% { transform: translateY(-3px); }
}

.dock button.on {
  color: #102a08;
  background: var(--tab-on);
  border-color: #1a5414;
  text-shadow: 0 1px 0 rgba(232, 255, 196, 0.65);
  box-shadow:
    0 3px 0 #144210,
    0 4px 10px rgba(46, 168, 36, 0.28),
    inset 0 1.5px 0 rgba(255, 255, 255, 0.65);
  opacity: 1;
  filter: none;
}

.dock button:disabled,
.dock button.locked {
  color: #6d665c;
  background: #cfc6ba;
  filter: grayscale(0.85);
  opacity: 0.72;
}

.dock .ui-ico {
  width: 20px;
  height: 20px;
  filter: drop-shadow(0 1px 0 rgba(255, 250, 232, 0.45));
}

.dock button.camp-fab {
  flex: 0 0 70px;
  width: 70px;
  height: 70px;
  margin-top: -24px;
  border-radius: 50%;
  border: 3.5px solid var(--stroke);
  background:
    radial-gradient(circle at 50% 30%, rgba(255, 248, 224, 0.55), transparent 62%),
    var(--wood-face);
  color: #5c4228;
  box-shadow:
    0 4px 0 var(--stroke-deep),
    0 6px 14px rgba(0, 0, 0, 0.38),
    inset 0 2px 0 rgba(255, 250, 230, 0.72),
    inset 0 0 0 3px rgba(120, 66, 18, 0.28);
}

.dock button.camp-fab .camp-num,
.dock button.camp-fab .camp-mark {
  font-size: 23px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 0 rgba(255, 250, 224, 0.65);
}

.dock button.camp-fab.ready {
  background:
    radial-gradient(circle at 50% 28%, #fff6be 0%, #ffc446 56%, #e07c10 100%);
  color: #361c06;
  box-shadow:
    0 4px 0 var(--stroke-deep),
    0 0 16px rgba(248, 174, 40, 0.45),
    inset 0 2px 0 rgba(255, 255, 240, 0.82),
    inset 0 0 0 3px rgba(168, 86, 10, 0.32);
  animation: camp-breathe 2.4s ease-in-out infinite;
}

.dock button.camp-fab.blocked {
  background: radial-gradient(circle at 50% 28%, #ff9878 0%, #df4636 58%, #9e1b12 100%);
  color: #fff8f0;
  text-shadow: 0 1.5px 0 #5a0e08;
}

.dock button.camp-fab.open {
  box-shadow: 0 0 0 3px rgba(240, 184, 58, 0.55), 0 4px 0 var(--stroke-deep);
}

@keyframes camp-breathe {
  0%,
  100% {
    transform: translateY(0) scale(1);
  }
  50% {
    transform: translateY(-2px) scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .page > * {
    animation: none;
  }

  .dock button.camp-fab.ready,
  .dock button .loot-badge {
    animation: none;
  }
}

/* 厚涂图标：粗深棕描边 + 各页签主色填充；战鼓营地钮：鼓面 + 鼓边铆钉带。 */
.dock .ui-ico path {
  stroke: #3a2208;
  stroke-width: 1.1;
  stroke-linejoin: round;
  paint-order: stroke fill;
}
.dock .ui-ico.ico-workshop { color: #e8821a; }
.dock .ui-ico.ico-encounters { color: #2f7ad8; }
.dock .ui-ico.ico-pvp { color: #e2574a; }
.dock .ui-ico.ico-tech { color: #b68af0; }
.dock .ui-ico.ico-workers { color: #ffd45a; }
.dock button.on .ui-ico { color: #fff4c8; }
.dock button .ui-ico { width: 24px; height: 24px; }
.dock button:not(.on):not(.camp-fab):not(.locked) {
  background: linear-gradient(180deg, #f3e4c2 0%, #dfc798 100%);
  box-shadow:
    0 3px 0 var(--stroke-deep),
    inset 0 1.5px 0 rgba(255, 250, 232, 0.78),
    inset 0 -2px 3px rgba(96, 56, 18, 0.18);
}
.dock button.camp-fab {
  border-color: #3a2208;
  background:
    radial-gradient(circle at 50% 38%, rgba(255, 248, 224, 0.5), transparent 58%),
    repeating-conic-gradient(from 0deg, #8a4f22 0 15deg, #6a3814 15deg 30deg);
  box-shadow:
    0 4px 0 var(--stroke-deep),
    0 6px 14px rgba(0, 0, 0, 0.38),
    inset 0 0 0 5px #e8c27a,
    inset 0 0 0 7px #3a2208,
    inset 0 -6px 8px rgba(60, 30, 8, 0.28);
}
.dock button.camp-fab.ready,
.dock button.camp-fab.blocked {
  box-shadow:
    0 4px 0 var(--stroke-deep),
    0 0 16px rgba(248, 174, 40, 0.45),
    inset 0 0 0 5px #e8c27a,
    inset 0 0 0 7px #3a2208;
}
</style>
