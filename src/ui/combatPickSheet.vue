<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, onUnmounted, ref, watch } from 'vue'
import { isAssistWorker } from '../sim/combatAssist'
import { isWorkerReadyToDeploy, workerMobilizeStatus } from '../sim/mobilize'
import {
  availableRuneQty,
  isRuneSlotUnlocked,
  listRunePickOptions,
  runeSlotLockedTip,
  runeSlotTapKind,
} from '../sim/runes'
import { isRuneItemId, RUNE_DEF } from '../sim/tables'
import type { RuneItemId, Worker } from '../sim/types'
import ActButton from './actButton.vue'
import ActIcon from './actIcon.vue'
import type { ActIconId } from './actIcons'
import CombatAttrRow from './combatAttrRow.vue'
import HelpMark from './helpMark.vue'
import ModeHelpSheet from './modeHelpSheet.vue'
import type { ModeHelpRow } from './modeHelp'
import { enemyPickCopy, type EnemyPickMode } from './enemyCardAction'
import { pushFloatTip } from './floatTips'
import { moduleNoticeOn } from '../sim/moduleUnlock'
import { useGameStore } from './gameStore'
import { isPickRecommendMark, orderPickByRecommend } from './combatPickOrder'
import {
  orderPickByTalent,
  raceTalentOf,
  type RaceTalentScene,
  workerMatchesTalentScene,
} from '../sim/raceTalent'
import { pickSlotNumber } from './pickSlot'
import { pickWorkerName } from './pickWorkerName'
import { qualityOf, workerQualityBadgeStyle, workerQualityNameStyle } from './workerQuality'
import WorkerAvatar from './workerAvatar.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    max: number
    candidates: Worker[]
    picked: string[]
    runes: Partial<Record<string, RuneItemId>>
    mode?: EnemyPickMode
    showRunes?: boolean
    showAssist?: boolean
    supplyBlocked?: boolean
    guideFlashConfirm?: boolean
    guideFlashRecommend?: boolean
    guideFlashRune?: boolean
    slotOffset?: number
    titleText?: string
    confirmText?: string
    confirmIcon?: ActIconId
    confirmTone?: 'combat' | 'gain' | 'produce'
    noteText?: string
    recommendLabel?: (worker: Worker) => string | null
    canPick?: (worker: Worker) => boolean
    talentScene?: RaceTalentScene | null
  }>(),
  {
    mode: 'start',
    showRunes: true,
    showAssist: true,
    supplyBlocked: false,
    guideFlashConfirm: false,
    guideFlashRecommend: false,
    guideFlashRune: false,
    slotOffset: 0,
    titleText: '',
    confirmText: '',
    noteText: '',
    talentScene: null,
  },
)

const emit = defineEmits<{
  close: []
  confirm: []
  toggle: [worker: Worker]
  invite: []
  'supply-warn': []
  'update:runes': [value: Partial<Record<string, RuneItemId>>]
}>()

const game = useGameStore()
let holdingPick = false
watch(
  () => props.open,
  (open) => {
    if (open && !holdingPick) {
      holdingPick = true
      game.beginCombatPickHold()
    } else if (!open && holdingPick) {
      holdingPick = false
      game.endCombatPickHold()
    }
  },
  { immediate: true },
)
onUnmounted(() => {
  if (holdingPick) {
    holdingPick = false
    game.endCombatPickHold()
  }
})

const helpOpen = ref(false)
const runePickWorkerId = ref<string | null>(null)
const copy = computed(() => enemyPickCopy(props.mode, props.max))
const sheetTitle = computed(() => props.titleText || copy.value.title)
const sheetConfirm = computed(() => props.confirmText || copy.value.confirm)
const runeSlotUnlocked = computed(() => isRuneSlotUnlocked(game.save))
const runeNotice = computed(() => runeSlotUnlocked.value && moduleNoticeOn(game.save, 'rune'))
const runeOptions = computed(() => listRunePickOptions(game.save))
const hint = computed(() => {
  const assist = props.showAssist ? '点邀请才加入 1 名临时助战。' : ''
  return `列出全体苦工与当前状态；工坊在岗或回血苦工可勾选预约「待出战」，空闲满血后自动出征。${assist}${copy.value.hintTail}`
})
const helpRows = computed<ModeHelpRow[]>(() => {
  const rows: ModeHelpRow[] = [{ label: '怎么玩', text: hint.value }]
  if (props.noteText) rows.push({ label: '提示', text: props.noteText })
  return rows
})

function recommend(worker: Worker): string | null {
  return props.recommendLabel?.(worker) ?? null
}

function workerStatus(worker: Worker) {
  return workerMobilizeStatus(game.save, worker)
}

const orderedCandidates = computed(() => {
  const pickable = props.candidates.filter((w) => workerStatus(w).pickable)
  const busy = props.candidates.filter((w) => !workerStatus(w).pickable)
  return [
    ...orderPickByTalent(orderPickByRecommend(pickable, recommend), props.talentScene),
    ...busy,
  ]
})

const pickedNeedsRally = computed(() =>
  props.picked.some((id) => {
    const w = props.candidates.find((row) => row.id === id)
    return !!w && !isWorkerReadyToDeploy(game.save, w)
  }),
)

function talentIcon(worker: Worker): string | null {
  if (!workerMatchesTalentScene(worker, props.talentScene)) return null
  return raceTalentOf(worker.race)?.icon ?? null
}

function canPickWorker(worker: Worker): boolean {
  if (!workerStatus(worker).pickable) return false
  return props.canPick ? props.canPick(worker) : true
}

function slotNumber(workerId: string): number | null {
  return pickSlotNumber(props.picked, workerId, props.slotOffset)
}

function equippedRune(workerId: string): RuneItemId | null {
  const id = props.runes[workerId]
  return isRuneItemId(id) ? id : null
}

function runeSlotLabel(workerId: string): string {
  const id = equippedRune(workerId)
  return id ? RUNE_DEF[id].label : '符文'
}

function openRunePick(workerId: string, ev?: Event) {
  ev?.stopPropagation()
  if (!props.showRunes) return
  if (!isRuneSlotUnlocked(game.save)) {
    pushFloatTip(runeSlotLockedTip())
    return
  }
  game.clearWorkerNew(workerId)
  runePickWorkerId.value = workerId
  game.markGuideRuneOpened()
  game.markModuleSeen('rune')
}

function onRuneSlotTap(worker: Worker, ev?: Event) {
  ev?.stopPropagation()
  if (!props.showRunes) return
  const kind = runeSlotTapKind(game.save, canPickWorker(worker))
  if (kind === 'locked') {
    pushFloatTip(runeSlotLockedTip())
    return
  }
  if (kind === 'open') openRunePick(worker.id, ev)
}

function closeRunePick() {
  runePickWorkerId.value = null
}

function pickRune(runeId: RuneItemId | null) {
  const workerId = runePickWorkerId.value
  if (!workerId) return
  if (!runeId) {
    const next = { ...props.runes }
    delete next[workerId]
    emit('update:runes', next)
    closeRunePick()
    return
  }
  if (availableRuneQty(game.save, props.runes, runeId, workerId) < 1) {
    pushFloatTip(`${RUNE_DEF[runeId].label}见底`, 'err')
    return
  }
  emit('update:runes', { ...props.runes, [workerId]: runeId })
  closeRunePick()
}

function closeAll() {
  helpOpen.value = false
  closeRunePick()
  emit('close')
}
</script>

<template>
  <div v-if="open" class="modal" role="dialog" aria-modal="true" :aria-label="sheetTitle" @click.self="closeAll">
    <div class="sheet">
      <div class="sheet-head">
        <p>{{ sheetTitle }}（最多 {{ max }} 人）</p>
        <div class="sheet-tools">
          <ActButton v-if="showAssist" icon="invite" kind="minor" @click="emit('invite')">邀请</ActButton>
          <HelpMark @click.stop="helpOpen = true" />
        </div>
      </div>
      <ul class="pick-list">
        <li v-for="w in orderedCandidates" :key="w.id" class="pick-row">
          <button
            type="button"
            class="pick-worker"
            :class="{
              on: picked.includes(w.id),
              assist: isAssistWorker(w),
              dim: !canPickWorker(w),
              'guide-flash':
                guideFlashRecommend && (recommend(w) === '推荐' || recommend(w) === '强烈推荐'),
            }"
            :disabled="!canPickWorker(w)"
            @click="emit('toggle', w)"
          >
            <span class="pick-face">
              <i v-if="isPickRecommendMark(recommend(w))" class="pick-rec-bar">推荐</i>
              <i v-if="recommend(w) === '克制'" class="pick-rec">克制</i>
              <WorkerAvatar size="sm" :race="w.race" :quality="w.qualityTier" :worker-id="w.id" />
            </span>
            <span class="pick-name">
              <b v-if="slotNumber(w.id)" class="pick-slot" :aria-label="`槽位 ${slotNumber(w.id)}`">{{ slotNumber(w.id) }}</b>
              <b class="qmark" :style="workerQualityBadgeStyle(w)">{{ qualityOf(w).label }}</b>
              <i v-if="isAssistWorker(w)" class="pick-assist">助战</i>
              <i v-else-if="w.isNew" class="pick-new">NEW</i>
              <CombatAttrRow class="pick-attrs" :attrs="w.combatAttrs" blank-empty />
              <b class="pick-worker-name" :style="workerQualityNameStyle(w)">{{ pickWorkerName(w) }}</b>
              <i v-if="talentIcon(w)" class="pick-talent" aria-hidden="true"><PaintedIcon :glyph="talentIcon(w)" /></i>
              <span class="pick-meta">· Lv{{ w.level }}</span>
              <i class="pick-status" :class="workerStatus(w).tone">{{ workerStatus(w).label }}</i>
            </span>
          </button>
          <span v-if="showRunes" class="act-hit rune-slot-hit" @click="onRuneSlotTap(w, $event)">
            <button
              type="button"
              class="rune-slot"
              :class="{
                on: runeSlotUnlocked && !!equippedRune(w.id),
                locked: !runeSlotUnlocked,
                fresh: runeNotice,
                'guide-flash': guideFlashRune && runeSlotUnlocked,
              }"
              :disabled="!runeSlotUnlocked || !canPickWorker(w)"
              :aria-label="`${pickWorkerName(w)} 符文槽`"
              @click.stop="onRuneSlotTap(w, $event)"
            >
              {{ runeSlotLabel(w.id) }}
            </button>
          </span>
        </li>
        <li v-if="!candidates.length" class="hint">尚无苦工，先去营地招募</li>
      </ul>
      <div v-if="pickedNeedsRally" class="rally-tip">
        含在岗/回血苦工：确认后标记「待出战」，空闲满血自动出征（急用可在卡片点强征）
      </div>
      <div class="row">
        <span class="act-hit" @click="supplyBlocked && emit('supply-warn')">
          <button
            type="button"
            :class="[confirmTone ? ['act', 'primary', confirmTone] : '', { 'guide-flash': guideFlashConfirm }]"
            :disabled="!picked.length || supplyBlocked"
            @click.stop="emit('confirm')"
          >
            <ActIcon v-if="confirmIcon" :name="confirmIcon" />
            <span>{{ sheetConfirm }}</span>
          </button>
        </span>
      </div>
    </div>
    <ModeHelpSheet v-if="helpOpen" :title="sheetTitle" :rows="helpRows" @close="helpOpen = false" />
  </div>

  <div v-if="open && showRunes && runePickWorkerId" class="modal" role="dialog" aria-modal="true" aria-label="选择符文" @click.self="closeRunePick">
    <div class="sheet rune-sheet">
      <p>选择符文（一人一槽，确认后消耗）</p>
      <p class="hint">列出全部种类与库存；短文案是本场效果。未选则空手出战。</p>
      <ul class="rune-list">
        <li>
          <button type="button" class="rune-item" :class="{ on: !equippedRune(runePickWorkerId) }" @click="pickRune(null)">
            <b>空槽</b>
            <span>不带符文</span>
          </button>
        </li>
        <li v-for="row in runeOptions" :key="row.id">
          <button
            type="button"
            class="rune-item"
            :class="{ on: equippedRune(runePickWorkerId) === row.id }"
            :disabled="availableRuneQty(game.save, runes, row.id, runePickWorkerId) < 1 && equippedRune(runePickWorkerId) !== row.id"
            @click="pickRune(row.id)"
          >
            <b>{{ row.label }} ×{{ availableRuneQty(game.save, runes, row.id, runePickWorkerId) }}</b>
            <span>{{ row.effect }}</span>
          </button>
        </li>
      </ul>
      <div class="row">
        <ActButton icon="close" kind="minor" @click="closeRunePick">关闭</ActButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(8, 28, 14, 0.58);
}

.sheet {
  width: min(520px, 100%);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 3px solid var(--gold-deep);
  border-radius: 16px;
  background: var(--plate);
  box-shadow: 0 6px 0 var(--shadow);
}

.sheet p,
.hint {
  margin: 0;
  line-height: 1.5;
}

.hint {
  color: var(--muted);
  font-size: 14px;
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sheet-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.sheet-tools :deep(.help-mark) {
  margin-left: 0;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.act-hit {
  display: inline-flex;
}

.row > .act-hit:has(.act.primary) {
  display: flex;
  flex: 1 1 100%;
  width: 100%;
}

.act-hit > :disabled {
  pointer-events: none;
}

.pick-list {
  max-height: 50vh;
  overflow: auto;
  margin: 0;
  padding: 8px 4px;
  list-style: none;
}

.pick-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.pick-list .pick-worker {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  width: auto;
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  text-align: left;
  filter: brightness(0.9);
}

.pick-face {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.pick-rec-bar {
  flex: none;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 24px;
  border: 1px solid #127a32;
  border-radius: 3px;
  background: #3ad14a;
  color: #fff;
  font-style: normal;
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0;
  writing-mode: vertical-rl;
  text-orientation: upright;
  pointer-events: none;
}

.rune-slot-hit {
  flex: 0 0 56px;
}

.rune-slot {
  position: relative;
  flex: 0 0 56px;
  width: 100%;
  min-width: 56px;
  min-height: 44px;
  padding: 4px 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.rune-slot.fresh::after {
  content: '';
  position: absolute;
  top: 2px;
  right: 2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
}

.rune-slot.on {
  background: var(--tab-on);
}

.rune-slot.locked,
.rune-slot:disabled {
  opacity: 0.45;
  filter: grayscale(0.35);
}

.rune-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 46vh;
  overflow: auto;
}

.rune-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
}

.rune-item span {
  color: var(--muted);
  font-size: 12px;
}

.rune-item.on {
  background: var(--tab-on);
}

.pick-slot {
  flex: none;
  min-width: 22px;
  padding: 1px 6px;
  border: 2px solid var(--gold-deep);
  border-radius: 999px;
  background: #f0c46a;
  color: #4a2c0a;
  font-style: normal;
  font-size: 12px;
  font-weight: 900;
  text-align: center;
}

.pick-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-family: var(--font-mono);
  color: var(--copper);
}

.pick-attrs {
  flex: none;
}

.pick-worker-name {
  font-weight: 700;
}

.pick-talent {
  font-style: normal;
  font-size: 14px;
  line-height: 1;
}

.pick-assist {
  font-style: normal;
  padding: 1px 7px;
  border: 2px solid #1f7a4a;
  border-radius: 999px;
  background: #d8f3e4;
  color: #14603a;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.pick-new {
  font-style: normal;
  padding: 1px 6px;
  border: 1px solid #7a1808;
  border-radius: 4px;
  background: linear-gradient(#ff6a3d, #d62828);
  color: #fff8e8;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.04em;
}

.pick-worker.assist {
  box-shadow: inset 0 0 0 2px #1f7a4a;
}

.pick-rec {
  position: absolute;
  z-index: 2;
  top: 0;
  left: 0;
  font-style: normal;
  padding: 0 4px;
  border: 1px solid #0e5a32;
  border-radius: 999px;
  background: #1f8a4a;
  color: #f4fff6;
  font-size: 10px;
  font-weight: 800;
  line-height: 16px;
  letter-spacing: 0;
  white-space: nowrap;
  pointer-events: none;
}

.pick-list .qmark {
  position: static;
  min-width: 22px;
  padding: 1px 7px;
  border: 2px solid currentColor;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-align: center;
}

.pick-worker.dim,
.pick-worker:disabled {
  opacity: 0.5;
  filter: grayscale(0.15);
}

.pick-list .pick-worker.on,
.pick-list .pick-worker.on:disabled {
  z-index: 1;
  color: var(--ink);
  background: #fff1c4;
  border: 4px solid #f0a020;
  box-shadow:
    0 0 0 2px #ffd56a,
    0 3px 0 #c47a12;
  filter: none;
  opacity: 1;
  transform: scale(1.03);
}

.pick-list .pick-worker.on::after {
  content: '✓';
  position: absolute;
  top: 2px;
  right: 4px;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border: 2px solid #c47a12;
  border-radius: 50%;
  background: #f5a524;
  color: #4a2c0a;
  font-size: 12px;
  font-weight: 900;
  line-height: 1;
}

.pick-list :deep(.chip) {
  flex: none;
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  aspect-ratio: 1;
}

.pick-status {
  margin-left: auto;
  padding: 1px 7px;
  border-radius: 999px;
  font-style: normal;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.45;
  white-space: nowrap;
  border: 1.5px solid transparent;
}

.pick-status.ready {
  background: #e6f6e4;
  border-color: #3f9a3a;
  color: #1f681c;
}

.pick-status.station {
  background: #fff2d6;
  border-color: #d08418;
  color: #8a4b06;
}

.pick-status.healing {
  background: #e2f3fa;
  border-color: #2f86ab;
  color: #155674;
}

.pick-status.busy {
  background: #ece6dc;
  border-color: #9e8e7a;
  color: #655748;
}

.rally-tip {
  padding: 6px 10px;
  border: 1.5px solid #d08418;
  border-radius: 8px;
  background: #fff5dc;
  color: #784006;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}
</style>
