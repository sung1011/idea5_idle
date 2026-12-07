<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  assignedWorkers,
  currentSpeed,
  stationBottleneckText,
  stationConsumeGroups,
  stationCycleS,
  stationLiveEfficiencyMul,
} from '../sim/query'
import { gatherStatusText, isGatherFrozen } from '../sim/gather'
import { formatRemainClock } from '../sim/march'
import { categoryPickOptions, selectedCategoryDef } from '../sim/stationProgress'
import { isFocusSupportedStation, stationFocusOptions } from '../sim/stationFocus'
import { stationWearView } from '../sim/stationWear'
import { isEmptyHp, isWoundedHp, stationHpEfficiencyLabel } from '../sim/workshopHp'
import { findCategory, ITEM_DEF, STATION_DEF, xpToNextLevel } from '../sim/tables'
import type { CategoryId, ItemId, StationId, Worker } from '../sim/types'
import ActButton from './actButton.vue'
import ConsumeJumpItem from './consumeJumpItem.vue'
import WorkerAvatar from './workerAvatar.vue'
import { formatConsumeToken } from './encounterDeal'
import { breakthroughChoices } from '../sim/beastCraft'
import { beastStationRecipeViews, type BeastRecipeCardView } from '../sim/pvpDailyMilestones'
import { itemQty } from '../sim/bank'
import { useGameStore } from './gameStore'
import { itemSourceFlashCategories, isItemSourceStationFlash } from './itemSource'
import { pushFloatTip } from './floatTips'
import HelpMark from './helpMark.vue'
import ModeHelpSheet from './modeHelpSheet.vue'
import { stationHelpCopy } from './stationHelp'
import StationTips from './stationTips.vue'
import UiSelect from './uiSelect.vue'
import type { UiSelectOption } from './uiSelect'
import { qualityOf, workerQualityNameStyle } from './workerQuality'
import { workerShortName } from './workerGroups'
import { stationProgressStyle } from './workshopTabs'
import { craftHaltText, craftProgressView, useFrameNow } from './visualProgress'

const props = defineProps<{
  stationId: StationId
}>()

const emit = defineEmits<{
  close: []
  openWorker: [worker: Worker]
}>()

const game = useGameStore()
const helpOpen = ref(false)
const coreOpen = ref(false)
const beastCook = computed(() => props.stationId === 'cooking')
const beastAlchemy = computed(() => props.stationId === 'alchemy')
const beastRecipes = computed(() => {
  if (props.stationId === 'cooking' || props.stationId === 'alchemy') {
    return beastStationRecipeViews(game.save, props.stationId)
  }
  return []
})
const coreStations = computed(() => breakthroughChoices(game.save))

function onBeastCraft(id: BeastRecipeCardView['id']) {
  if (id === 'boneSoup') game.craftBoneSoup()
  else if (id === 'hunterSkewer') game.craftHunterSkewer()
  else if (id === 'beastFeast') game.craftBeastFeast()
  else game.craftBeastOil()
}
const def = computed(() => STATION_DEF[props.stationId])
const station = computed(() => game.save.stations[props.stationId])
const cat = computed(() => selectedCategoryDef(game.save, props.stationId))
const crew = computed(() => assignedWorkers(game.save, props.stationId))
const duty = computed(() => crew.value[0] ?? null)
const cycleS = computed(() => stationCycleS(game.save, props.stationId))
const speed = computed(() => currentSpeed(game.save, props.stationId))
const speedFactor = computed(() => (cycleS.value > 0 ? speed.value * cycleS.value : 0))
const hpMul = computed(() => stationLiveEfficiencyMul(game.save, props.stationId))
const wear = computed(() => stationWearView(game.save, props.stationId))
const hpLabel = computed(() => {
  const worker = duty.value
  if (!worker) return '空岗'
  const body = isEmptyHp(worker) ? '空血' : isWoundedHp(worker) ? '残血' : '满血'
  return `${stationHpEfficiencyLabel(hpMul.value)} · ${body}`
})
const xpNeed = computed(() => xpToNextLevel(station.value.stationLevel))
const xpPct = computed(() => Math.min(100, Math.round((station.value.stationXp / Math.max(1, xpNeed.value)) * 100)))
const xpText = computed(() => formatStationXp(station.value.stationXp))
const consumeGroups = computed(() => stationConsumeGroups(game.save, props.stationId))
const stallLine = computed(() => stationBottleneckText(game.save, props.stationId))
const gatherLine = computed(() => gatherStatusText(game.save, props.stationId))
const frozen = computed(() => isGatherFrozen(game.save, props.stationId))
const help = computed(() => stationHelpCopy(props.stationId, station.value.stationLevel))
const playLine = computed(() => help.value.rows.find((row) => row.label === '怎么玩')?.text ?? '')
const outputLine = computed(() => {
  const bits = cat.value.outputs.map((io) => `${ITEM_DEF[io.itemId].label} ×${io.qty}`)
  const tail = bits.length ? bits.join('～') : '无'
  return `${tail}（${cat.value.label}）`
})
const pickCaption = computed(() => {
  if (props.stationId === 'hunting') return '猎物'
  if (props.stationId === 'mining') return '矿点'
  if (props.stationId === 'cooking') return '菜谱'
  return '品类'
})
const pickOptions = computed(() => categoryPickOptions(game.save, props.stationId))
const sourceFlashCats = computed(() => itemSourceFlashCategories(props.stationId))
const sourceFlashStation = computed(() => isItemSourceStationFlash(props.stationId))
const showCategoryPick = computed(() => pickOptions.value.length > 1 || sourceFlashCats.value.length > 0)
const categorySelectOptions = computed<UiSelectOption[]>(() => {
  const rows: UiSelectOption[] = pickOptions.value.map((c) => ({
    value: c.id,
    label: c.unlocked ? c.label : `${c.label}（Lv${c.unlockLevel}）`,
    disabled: !c.unlocked,
  }))
  const have = new Set(rows.map((row) => row.value))
  for (const id of sourceFlashCats.value) {
    if (have.has(id)) continue
    const row = findCategory(props.stationId, id)
    if (!row) continue
    rows.push({ value: id, label: `${row.label}（Lv${row.unlockLevel}）`, disabled: true })
  }
  return rows
})
const frameNow = useFrameNow()
const tone = computed(() => stationProgressStyle(props.stationId))
const craft = computed(() =>
  craftProgressView({
    progress: station.value.progress,
    speed: speed.value,
    assigned: crew.value.length,
    paused: !!station.value.stallReason || frozen.value,
    lastTick: game.save.lastTick,
    now: frameNow.value,
  }),
)
const craftSide = computed(() => {
  if (!craft.value.halted) return `剩 ${formatRemainClock(Math.ceil(craft.value.remainS))}`
  if (craft.value.halt === 'paused') return stallLine.value || (frozen.value ? gatherLine.value : null) || '暂停'
  return craftHaltText(craft.value.halt) ?? '暂停'
})

function formatStationXp(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function dutyText(worker: Worker) {
  return `${workerShortName(worker)} · ${qualityOf(worker).label} · Lv${worker.level}`
}

function consumeText(row: { itemId: (typeof consumeGroups.value)[number][number]['itemId']; need: number; have: number }) {
  return formatConsumeToken({ kind: 'item', itemId: row.itemId, qty: row.need }, row.have)
}

const focusSupported = computed(() => isFocusSupportedStation(props.stationId))
const focusOptions = computed(() => stationFocusOptions(game.save, props.stationId))
const activeFocusOption = computed(() => focusOptions.value.find((opt) => opt.active) ?? null)

function onPick(value: string) {
  const opt = pickOptions.value.find((c) => c.id === value)
  if (!opt?.unlocked) return
  game.selectCategory(props.stationId, value as CategoryId)
}

function onFocusPick(itemId: ItemId | null) {
  game.selectFocus(props.stationId, itemId)
}

function onWorker() {
  const worker = duty.value
  if (!worker) {
    pushFloatTip('这一站还没有人')
    return
  }
  emit('openWorker', worker)
}

function onHelpKey(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    if (helpOpen.value) helpOpen.value = false
    else emit('close')
  }
}

onMounted(() => window.addEventListener('keydown', onHelpKey))
onUnmounted(() => window.removeEventListener('keydown', onHelpKey))
</script>

<template>
  <Teleport to="body">
    <div class="modal" role="presentation" @click.self="emit('close')">
      <section
        class="sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="`${def.label}详情`"
        :data-station="stationId"
        :class="{ 'guide-flash': sourceFlashStation }"
      >
        <StationTips :station-id="stationId" />
        <header class="page-head">
          <h2 class="title">
            {{ def.label }}
            <span class="cat">{{ cat.label }}</span>
          </h2>
          <HelpMark :label="`查看${def.label}说明`" @click="helpOpen = true" />
          <button type="button" class="close" aria-label="关闭" @click="emit('close')">×</button>
        </header>
        <div class="station-level">
          <b>Lv{{ station.stationLevel }}</b>
          <i
            class="xp-track"
            role="progressbar"
            aria-label="站经验"
            :aria-valuenow="xpPct"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuetext="`${xpText} / ${xpNeed}`"
          >
            <b :style="{ width: xpPct + '%' }" />
          </i>
          <em>{{ xpText }} / {{ xpNeed }}</em>
        </div>
        <label v-if="showCategoryPick" class="pick">
          <span>{{ pickCaption }}</span>
          <UiSelect
            :model-value="station.selectedCategory"
            :options="categorySelectOptions"
            :aria-label="pickCaption"
            :flash-values="sourceFlashCats"
            @update:model-value="onPick"
          />
        </label>
        <section v-if="focusSupported" class="focus-box" aria-label="专注配方">
          <div class="focus-head">
            <b>专注配方 · 50% 祈愿</b>
            <span>{{ activeFocusOption ? `当前：${activeFocusOption.label}（50%）` : '当前：等概率均分' }}</span>
          </div>
          <div class="focus-pills">
            <button
              type="button"
              class="focus-pill"
              :class="{ on: !activeFocusOption }"
              @click="onFocusPick(null)"
            >
              随机均分
            </button>
            <button
              v-for="opt in focusOptions"
              :key="opt.itemId"
              type="button"
              class="focus-pill"
              :class="{ on: opt.active, locked: !opt.unlocked }"
              :disabled="!opt.unlocked"
              @click="onFocusPick(opt.itemId)"
            >
              <span>{{ opt.label }}</span>
              <small v-if="opt.unlocked">×{{ opt.qty }}</small>
              <small v-else>Lv{{ opt.unlockLevel }}</small>
            </button>
          </div>
        </section>
        <dl class="fields">
          <div>
            <dt>在岗</dt>
            <dd>
              <ul v-if="crew.length" class="duty-list">
                <li v-for="worker in crew" :key="worker.id">
                  <WorkerAvatar
                    size="md"
                    :race="worker.race"
                    :quality="worker.qualityTier"
                    :worker-id="worker.id"
                  />
                  <span :style="workerQualityNameStyle(worker)">{{ dutyText(worker) }}</span>
                </li>
              </ul>
              <template v-else>空岗</template>
            </dd>
          </div>
          <div>
            <dt>效率 / 体力</dt>
            <dd :class="{ low: hpMul < 1 }">{{ hpLabel }}</dd>
          </div>
          <div class="wear">
            <dt>掉血</dt>
            <dd>
              <p v-if="!wear.rows.length" class="wear-empty">{{ wear.emptyText }}</p>
              <ul v-else class="wear-list">
                <li v-for="row in wear.rows" :key="row.label">
                  <b>{{ row.label }}</b>
                  <span>{{ row.detail }}</span>
                </li>
              </ul>
              <p class="wear-meta">强度{{ wear.strength }} · {{ wear.remainText }}</p>
            </dd>
          </div>
          <div class="progress">
            <dt>制造进度</dt>
            <dd>
              <div class="craft" :class="{ halt: craft.halted }" :style="craft.halted ? undefined : tone">
                <i
                  class="craft-bar"
                  role="progressbar"
                  aria-label="制造进度"
                  :aria-valuenow="craft.percent"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  :aria-valuetext="craftSide"
                >
                  <b :style="{ width: craft.fillPct.toFixed(2) + '%' }" />
                  <em>{{ craft.percent }}%</em>
                </i>
                <span class="craft-side">{{ craftSide }}</span>
              </div>
            </dd>
          </div>
          <div>
            <dt>周期 / 速度</dt>
            <dd>{{ cycleS }}s · ×{{ speedFactor.toFixed(2) }}</dd>
          </div>
          <div>
            <dt>站经验</dt>
            <dd>Lv{{ station.stationLevel }} · {{ xpPct }}%</dd>
          </div>
          <div>
            <dt>消耗</dt>
            <dd>
              <template v-if="consumeGroups.length">
                <template v-for="(group, gi) in consumeGroups" :key="gi">
                  <span v-if="gi"> / </span>
                  <template v-for="(row, i) in group" :key="row.itemId">
                    <span v-if="i">、</span>
                    <ConsumeJumpItem :item-id="row.itemId" :text="consumeText(row)" :short="row.short" />
                  </template>
                </template>
              </template>
              <template v-else>无（{{ stationId === 'mining' || stationId === 'hunting' || stationId === 'herbalism' ? '采集' : '无配方' }}）</template>
            </dd>
          </div>
          <div>
            <dt>产出</dt>
            <dd>{{ outputLine }}</dd>
          </div>
          <div>
            <dt>怎么玩</dt>
            <dd>{{ playLine }}</dd>
          </div>
        </dl>
        <p v-if="gatherLine || frozen" class="note">{{ gatherLine || '采集暂停' }}</p>
        <p v-if="station.craftNotice" class="note">{{ station.craftNotice }}</p>
        <p v-if="stallLine" class="note jam">{{ stallLine }}</p>
        <section v-if="beastCook || beastAlchemy" class="beast-craft" aria-label="兽材料理">
          <div class="beast-head">
            <h3>兽材料理</h3>
            <span>兽材来源：PVP 困兽挑战宝箱 / 日结</span>
          </div>
          <div v-for="rec in beastRecipes" :key="rec.id" class="beast-recipe-card">
            <div class="beast-recipe-meta">
              <b>{{ rec.title }} <small>{{ rec.outputBadge }}</small></b>
              <span>{{ rec.effect }}</span>
            </div>
            <ActButton
              icon="crate"
              kind="primary"
              tone="produce"
              :cost="rec.costLine"
              :disabled="!rec.canCraft"
              @click="onBeastCraft(rec.id)"
            >制作{{ rec.title.replace(/ ×\d+$/, '') }}</ActButton>
          </div>
          <ActButton
            icon="crate"
            kind="primary"
            tone="produce"
            :cost="`困兽之核 ${itemQty(game.save, 'beastCore')}/1（直接升站点 1 级）`"
            :disabled="itemQty(game.save, 'beastCore') < 1"
            @click="coreOpen = true"
          >困兽之核突破</ActButton>
        </section>
        <div class="actions">
          <button type="button" @click="onWorker">苦工详情</button>
        </div>
      </section>
    </div>
    <div v-if="coreOpen" class="modal core" role="presentation" @click.self="coreOpen = false">
      <section class="sheet" role="dialog" aria-modal="true" aria-label="选择突破站点">
        <header>
          <h2 class="title">困兽之核</h2>
          <button type="button" class="close" aria-label="关闭" @click="coreOpen = false">×</button>
        </header>
        <p class="note">选一座已经开放的站点，直接升 1 级。</p>
        <button
          v-for="id in coreStations"
          :key="id"
          type="button"
          class="craft"
          @click="coreOpen = false; game.breakthroughStation(id)"
        >
          {{ STATION_DEF[id].label }}
        </button>
      </section>
    </div>
    <ModeHelpSheet v-if="helpOpen" :title="help.title" :rows="help.rows" @close="helpOpen = false" />
  </Teleport>
</template>

<style scoped>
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
  position: relative;
  width: min(480px, 100%);
  max-height: min(78vh, 640px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 16px calc(16px + var(--dock-height));
  border: 3px solid var(--gold-deep);
  border-radius: 16px 16px 12px 12px;
  background: var(--wood-face);
  box-shadow: 0 6px 0 var(--shadow);
}

header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.title {
  flex: 1 1 auto;
  margin: 0;
  font-size: 18px;
}

.cat {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 99px;
  background: #efe2c4;
  font-size: 11px;
  font-weight: 800;
}

.station-level {
  display: flex;
  align-items: center;
  gap: 8px;
}

.station-level > b {
  flex: 0 0 auto;
  font-size: 14px;
}

.xp-track {
  position: relative;
  flex: 1 1 auto;
  height: 10px;
  border-radius: 99px;
  background: rgba(90, 58, 20, 0.18);
  overflow: hidden;
}

.xp-track b {
  display: block;
  height: 100%;
  background: var(--bar-fill-green);
}

.station-level em {
  flex: 0 0 auto;
  font-style: normal;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.beast-craft {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1.5px solid #d5b47c;
  border-radius: 12px;
  background: rgba(255, 249, 236, 0.88);
}

.beast-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.beast-craft h3 {
  margin: 0;
  font-size: 14px;
}

.beast-head span {
  color: #825624;
  font-size: 11px;
  font-weight: 800;
}

.beast-recipe-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px;
  border: 1px solid #e2cca4;
  border-radius: 10px;
  background: rgba(255, 253, 247, 0.95);
}

.beast-recipe-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.beast-recipe-meta b {
  font-size: 13px;
  color: #4a2b0e;
}

.beast-recipe-meta b small {
  margin-left: 5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: #efe0c0;
  color: #70491e;
  font-size: 10.5px;
}

.beast-recipe-meta span {
  font-size: 11.5px;
  font-weight: 700;
  color: #6f502d;
}

.craft {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  padding: 8px 12px;
  border: none;
  border-radius: 12px;
  background: var(--copper);
  color: #fff;
  font-weight: 700;
}

.craft:disabled {
  opacity: 0.45;
}

.close {
  flex: 0 0 auto;
  min-width: 32px;
  min-height: 32px;
}

.pick {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 800;
}

.focus-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border: 1.5px solid #d5b47c;
  border-radius: 11px;
  background: linear-gradient(180deg, rgba(255, 250, 236, 0.96), rgba(247, 235, 206, 0.92));
}

.focus-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.focus-head b {
  color: #5b3712;
  font-size: 13px;
}

.focus-head span {
  color: #7b5324;
  font-weight: 800;
}

.focus-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.focus-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 3px 9px;
  border: 1.5px solid #c9a772;
  border-radius: 999px;
  background: #fff9eb;
  color: #4d3013;
  font-size: 12px;
  font-weight: 800;
}

.focus-pill small {
  font-size: 10px;
  font-weight: 800;
  color: #825b2e;
  font-variant-numeric: tabular-nums;
}

.focus-pill.on {
  opacity: 1;
  filter: none;
  border-color: #9e5310;
  background: linear-gradient(180deg, #e78827, #c66312);
  color: #fffaf0;
  box-shadow: 0 2px 0 rgba(90, 42, 8, 0.35);
}

.focus-pill.on small {
  color: #ffe9c2;
}

.focus-pill.locked {
  opacity: 0.55;
  background: #ece3cf;
}

.fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0;
}

.fields > div {
  padding: 8px;
  border: 1px solid var(--line, #e6d3ae);
  border-radius: 10px;
  background: rgba(255, 252, 244, 0.8);
}

.fields > div.progress,
.fields > div.wear,
.fields > div:nth-child(n + 6) {
  grid-column: 1 / -1;
}

.wear-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.wear-list li {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
}

.wear-list b {
  font-size: 13px;
}

.wear-list span,
.wear-empty,
.wear-meta {
  font-size: 12px;
  line-height: 1.4;
}

.wear-empty,
.wear-meta {
  margin: 0;
}

.wear-meta {
  margin-top: 4px;
}

.fields > div.progress {
  min-width: 0;
}

.fields > div.progress dd {
  min-width: 0;
}

.duty-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.duty-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.duty-list span {
  min-width: 0;
}

.craft {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.craft-bar {
  position: relative;
  flex: 1 1 auto;
  min-width: 6em;
  height: 22px;
  border-radius: 99px;
  background: rgba(90, 58, 20, 0.18);
  overflow: hidden;
}

.craft-bar b {
  display: block;
  height: 100%;
  background: var(--bar-fill-green);
}

.craft.halt .craft-bar b {
  background: linear-gradient(90deg, #d4cdc0, #9a8f7c);
}

.craft-bar em {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-style: normal;
  font-size: 12px;
  font-weight: 800;
  color: #3a2410;
  pointer-events: none;
}

.craft-side {
  flex: 0 1 auto;
  max-width: 46%;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

.craft.halt .craft-side {
  color: #6b5c4a;
}

dt {
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
}

dd {
  margin: 2px 0 0;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.4;
}

.low,
.jam {
  color: var(--danger);
}

.note {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
}

.actions {
  display: flex;
  gap: 8px;
}

.actions button {
  flex: 1 1 0;
}
</style>
