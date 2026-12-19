<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, ref } from 'vue'
import {
  TECH_TAB_IDS,
  TECH_TAB_LABELS,
  TECH_TREE,
  isRowOpen,
  isTechComplete,
  isTechMaxed,
  techActivateLabel,
  techProgressText,
  techRowLockReason,
  techTab as techTabDef,
  techTier,
  type TechNodeDef,
  type TechTabId,
} from '../sim/tech'
import type { TechId } from '../sim/types'
import { useGameStore } from './gameStore'
import { hudChipAmount, hudChipDetail } from './hudResource'
import HudResourceSheet from './hudResourceSheet.vue'
import HelpMark from './helpMark.vue'
import ModeHelpSheet from './modeHelpSheet.vue'
import { TECH_HELP } from './modeHelp'
import { selectTechTab, techTab } from './techTabs'
import { isGuideQuestFlash } from '../sim/guideQuest'

const game = useGameStore()
const selected = ref<TechNodeDef | null>(null)
const helpOpen = ref(false)
const pointsOpen = ref(false)
const points = computed(() => hudChipAmount(game.save, 'inspiration'))
const pointsLive = computed(() => (pointsOpen.value ? hudChipDetail(game.save, 'inspiration') : null))
const done = computed(() => isTechComplete(game.save))
const unlockedCount = computed(() => techTier(game.save))
const progressPct = computed(() => Math.round((unlockedCount.value / TECH_TREE.length) * 100))
const currentTab = computed(() => techTabDef(techTab.value))
const displayRows = computed(() => [...currentTab.value.rows].reverse())
const selectedLive = computed(() => {
  const node = selected.value
  if (!node) return null
  return {
    node,
    maxed: isTechMaxed(game.save, node.id),
    activateLabel: techActivateLabel(game.save, node.id),
    lockReason: techRowLockReason(game.save, node.tab, node.row),
  }
})

function selectTab(id: TechTabId) {
  selectTechTab(id)
  selected.value = null
}

function maxed(id: TechId) {
  return isTechMaxed(game.save, id)
}

function progress(id: TechId) {
  return techProgressText(game.save, id)
}

function nodeClass(node: TechNodeDef) {
  const flash = isGuideQuestFlash(game.save, 'tech') && isRowOpen(game.save, node.tab, node.row) && !maxed(node.id)
  if (maxed(node.id)) return flash ? 'on guide-flash' : 'on'
  if (isRowOpen(game.save, node.tab, node.row)) return flash ? 'ready guide-flash' : 'ready'
  return 'off'
}

function onNode(node: TechNodeDef) {
  selected.value = node
}

function activate() {
  const node = selected.value
  if (!node || maxed(node.id) || !isRowOpen(game.save, node.tab, node.row)) return
  game.researchTech(node.id)
}

function closeSheet() {
  selected.value = null
}
</script>

<template>
  <section class="panel tree">
    <header class="page-head">
      <h2 class="title">科技树</h2>
      <HelpMark @click="helpOpen = true" />
    </header>
    <div class="chips">
      <button type="button" class="chip" aria-label="可用灵感" @click="pointsOpen = true">
        <svg class="hud-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2.4 13.7 8.1 19.4 9.8 13.7 11.5 12 17.2 10.3 11.5 4.6 9.8 10.3 8.1ZM18.2 14.2 19 16.6 21.4 17.4 19 18.2 18.2 20.6 17.4 18.2 15 17.4 17.4 16.6Z"
          />
        </svg>
        <span>可用灵感 {{ points }}</span>
      </button>
    </div>
    <div class="bar xp" aria-label="科技进度">
      <i :style="{ width: `${progressPct}%` }" />
    </div>
    <nav class="sub" role="tablist" aria-label="科技分页">
      <button
        v-for="id in TECH_TAB_IDS"
        :key="id"
        type="button"
        role="tab"
        :aria-selected="techTab === id"
        :class="{ on: techTab === id }"
        @click="selectTab(id)"
      >
        {{ TECH_TAB_LABELS[id] }}
      </button>
    </nav>
    <p v-if="done" class="hint">科技树已满。</p>
    <ol class="rows">
      <li v-for="row in displayRows" :key="`${row.tab}-${row.row}`" class="row">
        <div class="opts" :class="`n${row.options.length}`">
          <button
            v-for="node in row.options"
            :key="node.id"
            type="button"
            class="node"
            :class="nodeClass(node)"
            :title="node.name"
            @click="onNode(node)"
          >
            <span class="ico" aria-hidden="true"><PaintedIcon :glyph="node.icon" /></span>
            <strong>{{ node.name }}</strong>
            <i class="prog">{{ progress(node.id) }}</i>
            <i v-if="maxed(node.id)" class="mark" aria-hidden="true"><PaintedIcon name="check" /></i>
          </button>
        </div>
      </li>
    </ol>

    <Teleport to="body">
      <div v-if="selectedLive" class="modal" role="dialog" aria-modal="true" :aria-label="selectedLive.node.name" @click.self="closeSheet">
        <div class="sheet">
          <header>
            <p class="sheet-ico" aria-hidden="true"><PaintedIcon :glyph="selectedLive.node.icon" /></p>
            <h2 class="title">{{ selectedLive.node.name }}</h2>
            <button type="button" class="close" @click="closeSheet">关闭</button>
          </header>
          <p class="desc">{{ selectedLive.node.desc }}</p>
          <div class="actions">
            <button
              v-if="selectedLive.maxed"
              type="button"
              disabled
            >
              已激活
            </button>
            <button
              v-else-if="selectedLive.lockReason"
              type="button"
              disabled
            >
              {{ selectedLive.lockReason }}
            </button>
            <button
              v-else
              type="button"
              @click="activate"
            >
              {{ selectedLive.activateLabel }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
    <HudResourceSheet v-if="pointsLive" :detail="pointsLive" @close="pointsOpen = false" />
    <ModeHelpSheet v-if="helpOpen" :title="TECH_HELP.title" :rows="TECH_HELP.rows" @close="helpOpen = false" />
  </section>
</template>

<style scoped>
.tree,
.chips,
.rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tree {
  padding: 12px 12px 10px;
}

p,
.hint {
  margin: 0;
  line-height: 1.5;
}

.hint,
.desc {
  color: var(--muted);
  font-size: 13px;
}

.title {
  font-family: var(--font-display);
  font-size: 22px;
  letter-spacing: 0.12em;
}

.chips {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
}

.chip {
  min-height: 32px;
  padding: 2px 10px 2px 6px;
  font-size: 13px;
}

.hud-ico {
  width: 18px;
  height: 18px;
  flex: 0 0 auto;
  color: var(--ink);
}

button.chip:hover:not(:disabled) {
  filter: none;
}

button.chip:active:not(:disabled) {
  transform: none;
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

.rows {
  position: relative;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
  gap: 12px;
}

.rows::before {
  content: '';
  position: absolute;
  top: 18px;
  bottom: 18px;
  left: 50%;
  width: 4px;
  transform: translateX(-50%);
  border-radius: 99px;
  background: linear-gradient(180deg, rgba(96, 54, 18, 0.35), rgba(242, 182, 62, 0.55), rgba(96, 54, 18, 0.35));
  box-shadow: 0 0 0 1px rgba(56, 33, 16, 0.2);
  pointer-events: none;
}

.row {
  position: relative;
  z-index: 1;
}

.opts {
  display: grid;
  gap: 8px;
}

.opts.n2 {
  grid-template-columns: 1fr 1fr;
}

.opts.n3 {
  grid-template-columns: 1fr 1fr 1fr;
}

.node {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 86px;
  padding: 12px 6px 9px;
  border-radius: 15px;
}

.node strong {
  font-family: var(--font-display);
  font-size: 14px;
  letter-spacing: 0.05em;
  font-weight: 400;
}

.node .ico {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1.5px solid rgba(82, 46, 16, 0.35);
  background: radial-gradient(circle at 50% 35%, rgba(255, 252, 240, 0.9), rgba(226, 194, 140, 0.65));
  box-shadow:
    inset 0 1px 2px rgba(42, 22, 6, 0.2),
    0 1px 0 rgba(255, 255, 255, 0.65);
  font-size: 20px;
  line-height: 1;
}

.node .prog {
  position: absolute;
  left: 7px;
  top: 5px;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(56, 33, 16, 0.12);
  font-family: var(--font-mono);
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  letter-spacing: 0;
  line-height: 1.25;
}

.node .mark {
  position: absolute;
  top: 5px;
  right: 7px;
  font-size: 14px;
  font-style: normal;
  font-weight: 900;
}

.node.on {
  color: #fffdf8;
  text-shadow: 0 1px 2px #14420e;
  background: linear-gradient(180deg, #98e654 0%, #44b432 52%, var(--moss-deep) 100%);
  border-color: #195612;
  box-shadow:
    0 4px 0 #14440e,
    0 6px 14px rgba(42, 150, 34, 0.28),
    inset 0 1.5px 0 rgba(232, 255, 200, 0.65);
}

.node.on .prog {
  background: rgba(16, 52, 12, 0.35);
  color: #f4ffe8;
}

.node.ready {
  background: var(--accent-face);
  border-color: #683a06;
  box-shadow:
    0 4px 0 #462604,
    0 6px 14px rgba(224, 138, 16, 0.28),
    inset 0 1.5px 0 rgba(255, 252, 228, 0.82);
}

.node.off {
  color: #6e5a44;
  background: linear-gradient(180deg, #f6eedc 0%, #dfd1b4 100%);
  border-color: #84725a;
  box-shadow:
    0 2.5px 0 #5e503e,
    inset 0 1px 0 rgba(255, 255, 255, 0.72);
  filter: grayscale(0.35);
}

.modal {
  position: fixed;
  inset: 0;
  z-index: var(--z-sheet);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 12px 0;
  background: rgba(8, 28, 14, 0.58);
}

.sheet {
  width: min(480px, 100%);
  position: relative;
  z-index: calc(var(--z-sheet) + 1);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 16px calc(16px + var(--dock-height));
  border: 3px solid var(--gold-deep);
  border-radius: 16px 16px 12px 12px;
  background: var(--plate);
  box-shadow: 0 6px 0 var(--shadow);
}

.sheet header {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}

.sheet .title {
  margin: 0;
  font-size: 20px;
}

.sheet-ico {
  margin: 0;
  font-size: 28px;
  line-height: 1;
}

.close {
  min-height: 32px;
  padding: 4px 10px;
}

.actions {
  display: flex;
}

.actions button {
  flex: 1 1 auto;
}
</style>
