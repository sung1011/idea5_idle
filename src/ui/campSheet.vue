<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { bankQty } from '../sim/bank'
import { campDockCount } from '../sim/campDock'
import { batchFusePairCount, isFuseTaught } from '../sim/fuse'
import { guideFuseCue, isGuideQuestFlash } from '../sim/guideQuest'
import { isModuleUnlocked, moduleLockedTip, moduleNoticeOn } from '../sim/moduleUnlock'
import { equippedCampDeco } from '../sim/monsterCodex'
import { FOOD_ITEM_IDS, ITEM_DEF, type FoodItemId } from '../sim/tables'
import { freeRecruitLeft, recruitOfferLabel } from '../sim/recruit'
import { recruitCost } from '../sim/tech'
import type { Worker } from '../sim/types'
import { workerWearHp } from '../sim/workshopHp'
import { appTab } from './appNav'
import { CAMP_STATION_DRAG_TIP, campDragStationTip } from './campDragTip'
import {
  CAMP_QUEUE_SLIDE_MS,
  campQueueHeadShift,
  campQueueTailEnterOffset,
  campQueueTailEntries,
  campQueueTailHold,
  isCampQueueSliding,
  setCampQueueSliding,
} from './campQueueSlide'
import { closeCampSheet } from './campDockNav'
import { CAMP_HELP_ROWS, CAMP_HELP_TITLE } from './campHelp'
import { foodHelpCopy, nextFoodHelp, REST_FOOD_HELP_ROWS, REST_FOOD_HELP_TITLE } from './foodHelp'
import FoodIcon from './foodIcon.vue'
import { pushFloatTip } from './floatTips'
import { useGameStore } from './gameStore'
import { hpBarFill } from './hpBar'
import ModeHelpSheet from './modeHelpSheet.vue'
import { REST_HEAD_BADGE, restQueueRows } from './restQueue'
import { restFoodBand } from './workshopQueueHead'
import { FUSE_JACKPOT_LINE, isFuseJackpotFlashing } from './fuseJackpotFlash'
import { isWorkerEatFlashing, workerEatFlashText } from './workerEatFlash'
import { isWorkerLevelFlashing } from './workerLevelFlash'
import PotionDock from './potionDock.vue'
import PotionIcon from './potionIcon.vue'
import RaceCodexSheet from './raceCodexSheet.vue'
import WorkerAvatar from './workerAvatar.vue'
import { workerPotionIconIds } from './workerPotionMark'
import WorkerDetailSheet from './workerDetailSheet.vue'
import { workerShortName } from './workerGroups'
import { raceTalentOf } from '../sim/raceTalent'
import { workerQualityNameStyle } from './workerQuality'
import {
  canDragWorker,
  canDropWorker,
  dropTargetEquals,
  dropTargetFromDataset,
  sameDragEndpoint,
  setWorkerDragActive,
  shouldStartWorkerDrag,
  workerDragEdgeDelta,
  type WorkerDragSource,
  type WorkerDropTarget,
} from './workerDrag'

const game = useGameStore()
const foodOpen = ref(false)
const foodHelp = ref<FoodItemId | null>(null)
const foodHelpPos = ref({ left: 8, top: 8 })
const foodRuleOpen = ref(false)
const campHelpOpen = ref(false)
const raceCodexOpen = ref(false)
const detailId = ref<string | null>(null)
const rows = computed(() => restQueueRows(game.save))
const heldTailIds = ref<string[]>([])
const enteringIds = ref<string[]>([])
const shownRows = computed(() => {
  const held = heldTailIds.value
  if (held.length === 0) return rows.value
  const skip = new Set(held)
  return rows.value.filter((row) => !skip.has(row.id))
})
const dispatchCount = computed(() => campDockCount(game.save))
const campDeco = computed(() => equippedCampDeco(game.save))
const fuseCue = computed(() => guideFuseCue(game.save, true))
const guideFlashRecruit = computed(() => isGuideQuestFlash(game.save, 'recruit'))
const guideFlashRestFood = computed(() => isGuideQuestFlash(game.save, 'restFood'))
const foodLocked = computed(() => !isModuleUnlocked(game.save, 'restFood'))
const recruitFreeLeft = computed(() => freeRecruitLeft(game.save))
const recruitFree = computed(() => recruitFreeLeft.value > 0)
const recruitPrice = computed(() => recruitCost(game.save))
const recruitOffer = computed(() => recruitOfferLabel(game.save))
const canRecruit = computed(() => recruitFree.value || game.save.diamonds >= recruitPrice.value)
const fuseUnlocked = computed(() => isFuseTaught(game.save))
const batchPairs = computed(() => batchFusePairCount(game.save))
const foodBand = computed(() => {
  const id = game.save.restFoodId
  return restFoodBand(id, id ? bankQty(game.save, id) : 0)
})
const foodLabel = computed(() => {
  const id = game.save.restFoodId
  if (!id) return '未选'
  return ITEM_DEF[id].label
})
const foodHelpBubble = computed(() => {
  const id = foodHelp.value
  if (!id) return null
  return foodHelpCopy(id, bankQty(game.save, id))
})

function hpFillStyle(worker: Worker) {
  return { width: `${(hpBarFill(workerWearHp(worker), worker.hpMax) * 100).toFixed(2)}%` }
}

const foodNotice = computed(() => !foodLocked.value && moduleNoticeOn(game.save, 'restFood'))

function onFood() {
  if (foodLocked.value) {
    pushFloatTip(moduleLockedTip('restFood'), 'err')
    return
  }
  game.markModuleSeen('restFood')
  foodOpen.value = true
}

function closeFoodHelp() {
  foodHelp.value = null
}

function closeFood() {
  foodOpen.value = false
  foodRuleOpen.value = false
  closeFoodHelp()
}

function onFoodHelp(ev: MouseEvent, id: FoodItemId) {
  ev.stopPropagation()
  const next = nextFoodHelp(foodHelp.value, id)
  foodHelp.value = next
  if (!next) return
  const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect()
  foodHelpPos.value = {
    left: Math.min(window.innerWidth - 228, Math.max(8, rect.left)),
    top: Math.min(window.innerHeight - 120, rect.bottom + 6),
  }
}

function onPickFood(itemId: FoodItemId | null) {
  closeFoodHelp()
  game.selectRestFood(itemId)
  closeFood()
}

function openDetail(worker: Worker) {
  game.clearWorkerNew(worker.id)
  detailId.value = worker.id
}

type DragSession = {
  workerId: string
  name: string
  source: WorkerDragSource
  startX: number
  startY: number
  x: number
  y: number
  active: boolean
  pointerId: number
  over: WorkerDropTarget | null
  tipped: boolean
}

const drag = ref<DragSession | null>(null)
const restListEl = ref<HTMLElement | null>(null)
const slidingIds = ref<string[]>([])
let edgeScrollFrame = 0
let slideTimer = 0
let slideGen = 0

function campRowEl(list: HTMLElement, id: string): HTMLElement | null {
  const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id
  const el = list.querySelector(`[data-worker="${escaped}"]`)
  return el instanceof HTMLElement ? el : null
}

function clearQueuedMotion() {
  window.clearTimeout(slideTimer)
  slideTimer = 0
  slidingIds.value = []
  enteringIds.value = []
  const list = restListEl.value
  if (list) {
    for (const el of list.querySelectorAll<HTMLElement>('[data-worker]')) {
      el.style.transition = ''
      el.style.transform = ''
    }
  }
}

function stopQueueSlide() {
  slideGen += 1
  clearQueuedMotion()
  heldTailIds.value = []
  setCampQueueSliding(false)
}

/** 出队滑完。若还有人等着进队尾，先把他们放出来，锁保持到进队动画开始。 */
function endHeadSlide() {
  clearQueuedMotion()
  if (heldTailIds.value.length > 0) {
    heldTailIds.value = []
    return
  }
  setCampQueueSliding(false)
}

function sameQueueIds(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) return false
  }
  return true
}

async function playCampQueueSlide(fromRects: Map<string, DOMRect>) {
  const gen = ++slideGen
  await nextTick()
  if (gen !== slideGen) return
  const list = restListEl.value
  if (!list) {
    setCampQueueSliding(false)
    heldTailIds.value = []
    return
  }
  const moves: HTMLElement[] = []
  for (const [id, from] of fromRects) {
    const el = campRowEl(list, id)
    if (!el) continue
    el.style.transition = 'none'
    el.style.transform = ''
    const to = el.getBoundingClientRect()
    const x = from.left - to.left
    const y = from.top - to.top
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue
    el.style.transform = `translate(${x}px, ${y}px)`
    moves.push(el)
  }
  if (gen !== slideGen) return
  if (moves.length === 0) {
    endHeadSlide()
    return
  }
  slidingIds.value = moves.map((el) => el.dataset.worker ?? '').filter((id) => id.length > 0)
  await nextTick()
  if (gen !== slideGen) return
  for (const el of moves) void el.offsetWidth
  for (const el of moves) el.style.transition = ''
  requestAnimationFrame(() => {
    if (gen !== slideGen) return
    for (const el of moves) el.style.transform = 'translate(0px, 0px)'
  })
  window.clearTimeout(slideTimer)
  slideTimer = window.setTimeout(() => {
    if (gen !== slideGen) return
    endHeadSlide()
  }, CAMP_QUEUE_SLIDE_MS)
}

async function playCampQueueTailEnter(ids: readonly string[]) {
  const gen = ++slideGen
  setCampQueueSliding(true)
  await nextTick()
  if (gen !== slideGen) return
  const list = restListEl.value
  if (!list) {
    setCampQueueSliding(false)
    return
  }
  const gap = Number.parseFloat(getComputedStyle(list).columnGap)
  const moves: HTMLElement[] = []
  for (const id of ids) {
    const el = campRowEl(list, id)
    if (!el) continue
    const offset = campQueueTailEnterOffset(el.getBoundingClientRect().width, gap)
    if (offset.x < 0.5 && offset.y < 0.5) continue
    el.style.transition = 'none'
    el.style.transform = `translate(${offset.x}px, ${offset.y}px)`
    moves.push(el)
  }
  if (gen !== slideGen) return
  if (moves.length === 0) {
    setCampQueueSliding(false)
    return
  }
  enteringIds.value = moves.map((el) => el.dataset.worker ?? '').filter((id) => id.length > 0)
  await nextTick()
  if (gen !== slideGen) return
  for (const el of moves) void el.offsetWidth
  for (const el of moves) el.style.transition = ''
  requestAnimationFrame(() => {
    if (gen !== slideGen) return
    for (const el of moves) el.style.transform = 'translate(0px, 0px)'
  })
  window.clearTimeout(slideTimer)
  slideTimer = window.setTimeout(() => {
    if (gen !== slideGen) return
    stopQueueSlide()
  }, CAMP_QUEUE_SLIDE_MS)
}

watch(
  () => rows.value.map((row) => row.id),
  (after, before) => {
    if (!before || sameQueueIds(before, after)) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      heldTailIds.value = []
      return
    }
    heldTailIds.value = campQueueTailHold(before, after) ?? []
  },
  { flush: 'pre' },
)

watch(
  () => shownRows.value.map((row) => row.id),
  (after, before) => {
    if (!before) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return
    if (campQueueHeadShift(before, after)) {
      const list = restListEl.value
      if (!list) {
        heldTailIds.value = []
        setCampQueueSliding(false)
        return
      }
      const fromRects = new Map<string, DOMRect>()
      for (const id of after) {
        if (!before.includes(id)) continue
        const el = campRowEl(list, id)
        if (!el) continue
        fromRects.set(id, el.getBoundingClientRect())
      }
      if (fromRects.size === 0) {
        endHeadSlide()
        return
      }
      window.clearTimeout(slideTimer)
      slideTimer = 0
      setCampQueueSliding(true)
      void playCampQueueSlide(fromRects)
      return
    }
    const entries = campQueueTailEntries(before, after)
    if (!entries) return
    window.clearTimeout(slideTimer)
    slideTimer = 0
    void playCampQueueTailEnter(entries)
  },
  { flush: 'pre' },
)

function stopEdgeScroll() {
  if (!edgeScrollFrame) return
  cancelAnimationFrame(edgeScrollFrame)
  edgeScrollFrame = 0
}

function hitTarget(x: number, y: number): WorkerDropTarget | null {
  const el = document.elementFromPoint(x, y)
  const node = el instanceof Element ? el.closest('[data-drop]') : null
  return node instanceof HTMLElement ? dropTargetFromDataset(node.dataset) : null
}

function tickEdgeScroll() {
  edgeScrollFrame = 0
  const session = drag.value
  const list = restListEl.value
  if (!session?.active || !list) return
  const rect = list.getBoundingClientRect()
  const delta = workerDragEdgeDelta(session.y, rect.top, rect.bottom)
  if (delta) {
    const max = Math.max(0, list.scrollHeight - list.clientHeight)
    const next = Math.min(max, Math.max(0, list.scrollTop + delta))
    if (next !== list.scrollTop) {
      list.scrollTop = next
      session.over = hitTarget(session.x, session.y)
    }
  }
  edgeScrollFrame = requestAnimationFrame(tickEdgeScroll)
}

function startEdgeScroll() {
  if (edgeScrollFrame) return
  edgeScrollFrame = requestAnimationFrame(tickEdgeScroll)
}

function unbindDrag() {
  stopEdgeScroll()
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
}

function onWorkerPointerDown(ev: PointerEvent, worker: Worker) {
  if (isCampQueueSliding()) return
  if (ev.pointerType === 'mouse' && ev.button !== 0) return
  if (worker.assignment !== null) return
  unbindDrag()
  const source: WorkerDragSource = { kind: 'rest', workerId: worker.id }
  drag.value = {
    workerId: worker.id,
    name: workerShortName(worker),
    source,
    startX: ev.clientX,
    startY: ev.clientY,
    x: ev.clientX,
    y: ev.clientY,
    active: false,
    pointerId: ev.pointerId,
    over: null,
    tipped: false,
  }
  ev.preventDefault()
  const handle = ev.currentTarget
  if (handle instanceof Element) {
    try {
      handle.setPointerCapture(ev.pointerId)
    } catch {
      // already released
    }
  }
  window.addEventListener('pointermove', onDragMove, { passive: false })
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}

function onDragMove(ev: PointerEvent) {
  if (isCampQueueSliding()) return
  const session = drag.value
  if (!session || session.pointerId !== ev.pointerId) return
  ev.preventDefault()
  session.x = ev.clientX
  session.y = ev.clientY
  if (!session.active) {
    if (!canDragWorker(game.save, session.workerId)) return
    const dx = session.x - session.startX
    const dy = session.y - session.startY
    if (!shouldStartWorkerDrag(session.source, dx, dy)) return
    session.active = true
    setWorkerDragActive(true)
    startEdgeScroll()
    game.clearWorkerNew(session.workerId)
  }
  session.over = hitTarget(ev.clientX, ev.clientY)
  if (!session.tipped && campDragStationTip(appTab.value === 'workshop', session.over)) {
    session.tipped = true
    pushFloatTip(CAMP_STATION_DRAG_TIP, 'err')
  }
}

function onDragEnd(ev: PointerEvent) {
  const session = drag.value
  if (!session || session.pointerId !== ev.pointerId) return
  unbindDrag()
  const source = session.source
  const over = session.over ?? hitTarget(ev.clientX, ev.clientY)
  const wasActive = session.active
  drag.value = null
  setWorkerDragActive(false)
  if (!wasActive || isCampQueueSliding()) return
  if (over && !sameDragEndpoint(source, over)) {
    if (over.kind === 'slot' && appTab.value !== 'workshop') {
      if (!session.tipped) pushFloatTip(CAMP_STATION_DRAG_TIP, 'err')
      return
    }
    game.dragAssign(source, over)
    return
  }
  if (!session.tipped && campDragStationTip(appTab.value === 'workshop', over)) {
    pushFloatTip(CAMP_STATION_DRAG_TIP, 'err')
  }
}

function restWorkerDropClass(workerId: string): string {
  const session = drag.value
  if (!session?.active) return ''
  const target: WorkerDropTarget = { kind: 'restWorker', workerId }
  if (canDropWorker(game.save, session.source, target)) return 'drop-ok'
  if (dropTargetEquals(session.over, target)) return 'drop-no'
  return ''
}

onUnmounted(() => {
  unbindDrag()
  stopQueueSlide()
  setWorkerDragActive(false)
})
</script>

<template>
  <Teleport to="body">
    <div class="camp-mask" :class="{ passing: drag?.active }" @click.self="closeCampSheet">
      <section class="camp-sheet" :class="{ 'guide-flash': fuseCue === 'drag' }" role="dialog" aria-modal="true" aria-label="营地" data-drop="rest">
        <button type="button" class="camp-codex" aria-label="苦工图鉴" @click="raceCodexOpen = true">鉴</button>
        <button type="button" class="camp-help" aria-label="营地说明" @click="campHelpOpen = true">？</button>
        <button type="button" class="close" aria-label="关闭" @click="closeCampSheet">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
          </svg>
        </button>
        <header class="head">
          <h2>营地 · 可派 {{ dispatchCount }}<span v-if="campDeco" class="deco"> · {{ campDeco }}</span></h2>
        </header>
        <div class="actions" :class="{ 'with-batch': fuseUnlocked }">
          <button
            type="button"
            class="food"
            :class="{ locked: foodLocked, low: foodBand.low, fresh: foodNotice, 'guide-flash': guideFlashRestFood }"
            :aria-label="foodLocked ? '营地伙食未开放' : `营地伙食 · ${foodLabel}`"
            @click="onFood"
          >
            <FoodIcon v-if="foodBand.itemId" :name="foodBand.itemId" />
            <svg v-else class="bowl" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 10h16c0 5-3.2 8-8 8s-8-3-8-8z" fill="none" stroke="currentColor" stroke-width="2" />
              <path d="M8 10c.4-2 1.6-3 2.4-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
            伙食 · {{ foodLabel }}
          </button>
          <button
            v-if="fuseUnlocked"
            type="button"
            class="batch-merge"
            :class="{ off: batchPairs <= 0 }"
            :disabled="batchPairs <= 0"
            :aria-label="batchPairs > 0 ? `一键合成 · 可合 ${batchPairs} 对` : '一键合成 · 保底留 6 人'"
            @click="game.batchFuse()"
          >
            <span class="batch-title">一键合成</span>
            <span class="batch-sub">{{ batchPairs > 0 ? `可合 ${batchPairs} 对` : '保底 6 人' }}</span>
          </button>
          <button
            type="button"
            class="recruit"
            :class="{ off: !canRecruit, 'guide-flash': guideFlashRecruit || fuseCue === 'recruit' || fuseCue === 'wait' }"
            :disabled="!canRecruit"
            :aria-label="recruitFree ? `抽苦工 · ${recruitOffer}` : `抽苦工 · ${recruitPrice} 钻`"
            @click="game.recruit()"
          >
            <span class="recruit-label">
              <svg class="dice" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2" />
                <circle cx="9" cy="9" r="1.3" fill="currentColor" />
                <circle cx="15" cy="15" r="1.3" fill="currentColor" />
                <circle cx="15" cy="9" r="1.3" fill="currentColor" />
                <circle cx="9" cy="15" r="1.3" fill="currentColor" />
              </svg>
              抽苦工
            </span>
            <span class="price">
              <template v-if="recruitFree">{{ recruitOffer }}</template>
              <template v-else>
                <i class="sprite sprite-res diamonds" aria-hidden="true" />
                {{ recruitPrice }}
              </template>
            </span>
          </button>
        </div>
        <div class="board">
          <div v-if="rows.length" ref="restListEl" class="list">
            <div
              v-for="row in shownRows"
              :key="row.id"
              class="row"
              :class="[
                restWorkerDropClass(row.id),
                {
                  dim: row.dim,
                  'queue-dim': row.dim,
                  blocked: row.badge === '堵队',
                  head: row.badge === '队首',
                  'queue-ready': row.badge === REST_HEAD_BADGE,
                  'queue-slide': slidingIds.includes(row.id),
                  'queue-enter': enteringIds.includes(row.id),
                  'level-flash': isWorkerLevelFlashing(row.id),
                  'eat-flash': isWorkerEatFlashing(row.id),
                  'jackpot-flash': isFuseJackpotFlashing(row.id),
                },
              ]"
              data-drop="rest-worker"
              :data-worker="row.id"
              @pointerdown="onWorkerPointerDown($event, row.worker)"
            >
              <i v-if="row.mobilizing" class="badge rally">待出战</i>
              <i v-else-if="row.badge" class="badge">{{ row.badge }}</i>
              <button
                type="button"
                class="info"
                :aria-label="`${workerShortName(row.worker)} 详情`"
                @pointerdown.stop
                @click.stop="openDetail(row.worker)"
              >i</button>
              <span class="face" :class="{ jackpot: isFuseJackpotFlashing(row.id) }">
                <WorkerAvatar
                  ring="camp"
                  size="lg"
                  :show-new="!!row.worker.isNew"
                  :race="row.worker.race"
                  :quality="row.worker.qualityTier"
                  :worker-id="row.worker.id"
                />
                <em v-if="isFuseJackpotFlashing(row.id)" class="jackpot-line">{{ FUSE_JACKPOT_LINE }}</em>
                <i v-if="row.orderMark" class="order" :class="{ muted: row.orderMuted }">{{ row.orderMark }}</i>
                <span
                  v-if="workerPotionIconIds(row.worker, game.save.elapsedS).length"
                  class="potion-marks"
                >
                  <PotionIcon
                    v-for="id in workerPotionIconIds(row.worker, game.save.elapsedS)"
                    :key="id"
                    :name="id"
                  />
                </span>
              </span>
              <em v-if="workerEatFlashText(row.id)" class="eat-float">{{ workerEatFlashText(row.id) }}</em>
              <b class="name" :style="workerQualityNameStyle(row.worker)">
                {{ workerShortName(row.worker) }}
                <i v-if="raceTalentOf(row.worker.race)" class="talent-mark"><PaintedIcon :glyph="raceTalentOf(row.worker.race)?.icon" /></i>
              </b>
              <span class="hp-track" aria-hidden="true">
                <i class="hp" :style="hpFillStyle(row.worker)" />
              </span>
            </div>
          </div>
          <p v-else class="empty">无人</p>
        </div>
        <PotionDock />
      </section>
    </div>
  </Teleport>

  <Teleport to="body">
    <div v-if="drag?.active" class="drag-ghost" :style="{ left: `${drag.x}px`, top: `${drag.y}px` }">
      {{ drag.name }}
    </div>
  </Teleport>

  <WorkerDetailSheet v-if="detailId" :worker-id="detailId" @close="detailId = null" />

  <Teleport to="body">
    <div v-if="foodOpen" class="food-mask" role="dialog" aria-modal="true" aria-label="选择伙食" @click.self="closeFood">
      <div class="food-sheet">
        <header>
          <h2>选择伙食</h2>
          <span class="sheet-head-actions">
            <button type="button" class="food-rule" aria-label="伙食说明" @click="closeFoodHelp(); foodRuleOpen = true">？</button>
            <button type="button" class="close" @click="closeFood">关闭</button>
          </span>
        </header>
        <div class="food-picks">
          <div v-for="id in FOOD_ITEM_IDS" :key="id" class="pick-cell">
            <div class="potion-pick-row">
              <button
                type="button"
                class="potion-pick-main"
                :class="{ on: game.save.restFoodId === id }"
                :aria-pressed="game.save.restFoodId === id"
                :disabled="bankQty(game.save, id) <= 0"
                @click="onPickFood(id)"
              >
                {{ ITEM_DEF[id].label }} ×{{ bankQty(game.save, id) }}
              </button>
              <button
                type="button"
                class="potion-help pick"
                data-food-help
                :aria-pressed="foodHelp === id"
                :aria-label="`查看 ${ITEM_DEF[id].label} 效果`"
                @click.stop="onFoodHelp($event, id)"
              >i</button>
            </div>
          </div>
          <div class="pick-cell">
            <button type="button" :class="{ on: !game.save.restFoodId }" :aria-pressed="!game.save.restFoodId" @click="onPickFood(null)">
              不选
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>

  <Teleport to="body">
    <ModeHelpSheet v-if="campHelpOpen" :title="CAMP_HELP_TITLE" :rows="CAMP_HELP_ROWS" @close="campHelpOpen = false" />
  </Teleport>

  <Teleport to="body">
    <RaceCodexSheet v-if="raceCodexOpen" @close="raceCodexOpen = false" />
  </Teleport>

  <Teleport to="body">
    <ModeHelpSheet v-if="foodRuleOpen" :title="REST_FOOD_HELP_TITLE" :rows="REST_FOOD_HELP_ROWS" @close="foodRuleOpen = false" />
  </Teleport>

  <Teleport to="body">
    <div
      v-if="foodHelpBubble"
      class="food-bubble"
      data-food-bubble
      role="dialog"
      :aria-label="foodHelpBubble.title"
      :style="{ left: `${foodHelpPos.left}px`, top: `${foodHelpPos.top}px` }"
    >
      <b>{{ foodHelpBubble.title }}</b>
      <p>{{ foodHelpBubble.effect }}</p>
      <small>库存 ×{{ foodHelpBubble.stock }}</small>
    </div>
  </Teleport>
</template>

<style scoped>
.camp-mask {
  position: fixed;
  inset: 0;
  z-index: var(--z-sheet);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 12px 12px calc(72px + env(safe-area-inset-bottom, 0px));
  background: rgba(8, 24, 12, 0.56);
  backdrop-filter: blur(2.5px);
}

.camp-mask.passing {
  pointer-events: none;
}

.camp-mask.passing .camp-sheet {
  pointer-events: auto;
}

.camp-sheet {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(440px, 100%);
  max-height: min(78vh, 680px);
  overflow: hidden;
  padding: 10px 12px 12px;
  border: 3.5px solid var(--stroke);
  border-radius: 20px;
  background:
    var(--wood-grain),
    linear-gradient(180deg, #f6d8a2 0%, #dfa654 48%, #ba782e 100%);
  background-blend-mode: multiply, normal;
  box-shadow:
    inset 0 2px 0 rgba(255, 248, 224, 0.72),
    0 6px 0 var(--stroke-deep),
    0 16px 32px rgba(0, 0, 0, 0.48);
  color: var(--ink);
}

.camp-codex,
.camp-help {
  position: absolute;
  top: 7px;
  z-index: 3;
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  min-width: 32px;
  min-height: 32px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid var(--stroke);
  background: var(--plaque-face);
  color: #4a2c0c;
  font-size: 15px;
  font-weight: 900;
  line-height: 1;
  box-shadow: 0 2.5px 0 var(--stroke-deep), inset 0 1px 0 rgba(255, 252, 236, 0.8);
}

.camp-codex {
  right: 88px;
}

.camp-help {
  right: 48px;
  font-size: 17px;
}

.close {
  position: absolute;
  top: 7px;
  right: 8px;
  z-index: 3;
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  min-width: 32px;
  min-height: 32px;
  padding: 0;
  border-radius: 50%;
  line-height: 1;
  color: #fff8f4;
  border: 2px solid #631610;
  background: linear-gradient(180deg, #f26454, #c43228);
  box-shadow: 0 2.5px 0 #5a120c, inset 0 1px 0 rgba(255, 220, 210, 0.55);
}

.close svg {
  display: block;
  width: 16px;
  height: 16px;
  margin: 0 auto;
}

.head {
  display: flex;
  flex-direction: row;
  align-items: center;
  min-height: 32px;
  padding: 0 120px 0 4px;
  margin: 0 0 8px;
}

h2 {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  font-size: 18px;
  font-weight: 400;
  letter-spacing: 0.04em;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #341c08;
  text-shadow: 0 1px 0 rgba(255, 246, 214, 0.78);
}

.board {
  flex: 1 1 auto;
  min-height: 0;
  padding: 8px;
  border: 2px solid rgba(56, 33, 16, 0.52);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(52, 28, 10, 0.42), rgba(76, 42, 16, 0.32));
  box-shadow:
    inset 0 3px 8px rgba(28, 12, 4, 0.38),
    0 1px 0 rgba(255, 244, 214, 0.45);
}

.list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  align-content: start;
  max-height: min(46vh, 360px);
  overflow: auto;
}

.row {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-height: 112px;
  padding: 18px 4px 8px;
  overflow: hidden;
  border: 1.5px solid rgba(72, 40, 14, 0.62);
  border-radius: 11px;
  background: linear-gradient(180deg, rgba(254, 244, 220, 0.9), rgba(232, 200, 148, 0.82));
  box-shadow:
    0 2px 0 rgba(48, 24, 8, 0.35),
    inset 0 1px 0 rgba(255, 252, 240, 0.8);
  touch-action: none;
}

.row.dim,
.row.queue-dim {
  opacity: 0.55;
}

.row.queue-ready {
  border-color: #2c8624;
  background: linear-gradient(180deg, #fff9d8 0%, #f4dc8a 100%);
  box-shadow:
    0 2px 0 rgba(34, 88, 24, 0.42),
    inset 0 1px 0 rgba(255, 255, 246, 0.9);
}

.row.queue-slide,
.row.queue-enter {
  z-index: 2;
  transition: transform 0.3s linear;
}

.row.drop-ok {
  box-shadow: inset 0 0 0 2px #3f9a3a;
}

.row.drop-no {
  box-shadow: inset 0 0 0 2px #e24a3a;
}

.row.eat-flash {
  overflow: visible;
  z-index: 3;
  animation: eat-glow 0.7s ease-out;
}

.row.jackpot-flash {
  overflow: visible;
  z-index: 4;
}

.badge {
  position: absolute;
  top: 3px;
  left: 3px;
  z-index: 2;
  padding: 0 4px;
  border-radius: 4px;
  background: #3f9a3a;
  color: #f4ffe8;
  font-style: normal;
  font-size: 10px;
  font-weight: 900;
  line-height: 1.4;
  pointer-events: none;
}

.badge.rally {
  background: #b85d18;
  color: #fff8ea;
}

.face {
  position: relative;
  display: inline-flex;
  line-height: 0;
}

.face.jackpot::before,
.face.jackpot::after {
  content: '';
  position: absolute;
  z-index: 4;
  pointer-events: none;
  border-radius: 50%;
  animation: jackpot-spark 0.9s ease-out forwards;
}

.face.jackpot::before {
  inset: -4px;
  box-shadow:
    0 0 0 2px rgba(255, 236, 140, 0.95),
    0 0 10px 3px rgba(255, 196, 64, 0.85);
}

.face.jackpot::after {
  inset: -10px;
  background:
    radial-gradient(circle at 18% 8%, #fff8c8 0 2px, transparent 3px),
    radial-gradient(circle at 88% 16%, #ffe27a 0 2.5px, transparent 3.5px),
    radial-gradient(circle at 8% 78%, #fff 0 1.5px, transparent 2.5px),
    radial-gradient(circle at 92% 82%, #ffd56a 0 2px, transparent 3px);
}

.jackpot-line {
  position: absolute;
  left: 50%;
  top: -16px;
  z-index: 5;
  color: #8a3e08;
  font-size: 13px;
  font-style: normal;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  text-shadow:
    0 1px 0 #fff6d0,
    0 0 6px #ffe27a;
  pointer-events: none;
  animation: jackpot-line 0.9s ease-out forwards;
}

.order {
  position: absolute;
  top: -3px;
  left: -3px;
  z-index: 3;
  min-width: 13px;
  height: 13px;
  padding: 0 2px;
  border-radius: 4px;
  background: #24180e;
  color: #fff;
  font-style: normal;
  font-size: 9px;
  font-weight: 900;
  line-height: 13px;
  text-align: center;
  pointer-events: none;
}

.potion-marks {
  position: absolute;
  right: -4px;
  bottom: -4px;
  z-index: 3;
  display: flex;
  gap: 1px;
  pointer-events: none;
}

.potion-marks :deep(.potion-ico) {
  width: 14px;
  height: 14px;
  padding: 1px;
  border-radius: 4px;
  background: #14331c;
  box-shadow: 0 0 0 1px #d8f3e4;
}

.order.muted {
  background: #8a837a;
  color: #d5cfc6;
}

.row.blocked .badge {
  background: #e24a3a;
  color: #fff8f0;
}

.info {
  position: absolute;
  top: 2px;
  right: 2px;
  z-index: 2;
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
  padding: 0;
  border: 1px solid #6a5030;
  border-radius: 50%;
  background: rgba(70, 48, 24, 0.55);
  color: #fff6e4;
  font-size: 11px;
  font-weight: 900;
  line-height: 16px;
  box-shadow: none;
}

.name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.2;
  text-align: center;
}

.talent-mark {
  display: inline-grid;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-left: 3px;
  border: 1.5px solid #5a3a1c;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff8e2, #ecd7a4);
  box-shadow: 0 1px 0 rgba(58, 34, 8, 0.5);
  font-style: normal;
  font-size: 11px;
  line-height: 1;
  vertical-align: middle;
}

.hp-track {
  width: 72%;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(30, 16, 6, 0.45);
  box-shadow: inset 0 1px 1px rgba(0, 0, 0, 0.35);
}

.hp {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--bar-fill-green);
}

.row.eat-flash .hp {
  background: linear-gradient(90deg, #e8ff9a, #7adf4a);
}

.actions {
  display: grid;
  grid-template-columns: 1fr 1.15fr;
  gap: 8px;
  margin: 0 0 8px;
}

.actions.with-batch {
  grid-template-columns: 1fr 0.85fr 1.1fr;
}

.batch-merge {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 56px;
  padding: 6px 6px;
  border: 2px solid #8a4b0c;
  border-radius: 12px;
  background: linear-gradient(180deg, #ffd46a, #e28d22);
  color: #3d1d04;
  box-shadow:
    0 3px 0 #703906,
    inset 0 1px 0 rgba(255, 250, 224, 0.85);
}

.batch-merge.off,
.batch-merge:disabled {
  opacity: 0.55;
  filter: grayscale(0.25);
  box-shadow: 0 2px 0 rgba(72, 42, 16, 0.35);
}

.batch-title {
  font-size: 13px;
  font-weight: 900;
  line-height: 1.15;
}

.batch-sub {
  font-size: 10px;
  font-weight: 800;
  opacity: 0.88;
  line-height: 1.1;
}

.food,
.recruit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 56px;
  padding: 6px 8px;
  border: 2px solid var(--stroke);
  border-radius: 12px;
  font-weight: 900;
}

.food {
  position: relative;
  background: var(--wood-face);
  color: var(--ink);
  font-size: 14px;
}

.food.fresh::after {
  content: '';
  position: absolute;
  top: 6px;
  right: 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px var(--wood-face);
}

.food.low {
  color: #b42318;
}

.food :deep(.food-ico),
.bowl {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
}

.recruit {
  flex-direction: column;
  gap: 0;
  background: var(--accent-face);
  color: #3a2208;
}

.recruit-label,
.price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  line-height: 1.15;
}

.recruit-label {
  font-size: 16px;
}

.price {
  font-size: 13px;
}

.dice {
  width: 18px;
  height: 18px;
}

.price .sprite-res {
  width: 16px;
  height: 16px;
}

.food.locked,
.recruit.off,
.recruit:disabled {
  filter: grayscale(1);
  opacity: 0.55;
}

.empty {
  margin: 28px 0;
  text-align: center;
  color: #f6e2bc;
  font-weight: 800;
}

.eat-float {
  position: absolute;
  left: 36px;
  top: 2px;
  z-index: 4;
  color: #2f7a22;
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  pointer-events: none;
  animation: eat-float 0.7s ease-out forwards;
}

.drag-ghost {
  position: fixed;
  z-index: calc(var(--z-sheet) + 4);
  pointer-events: none;
  transform: translate(-50%, -120%);
  min-height: 32px;
  padding: 6px 10px;
  border: 2px solid var(--gold-deep);
  border-radius: 10px;
  background: var(--accent-face);
  color: var(--ink);
  font-size: 12px;
  font-weight: 900;
  box-shadow: 0 4px 0 var(--gold-deep);
}

.food-mask {
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-sheet) + 2);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 12px 0;
  background: rgba(8, 28, 14, 0.58);
}

.food-sheet {
  width: min(480px, 100%);
  max-height: min(78vh, 640px);
  overflow: auto;
  padding: 16px 16px calc(16px + var(--dock-height));
  border: 3px solid var(--gold-deep);
  border-radius: 16px 16px 12px 12px;
  background: var(--wood-face);
}

.food-sheet header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}

.food-sheet h2 {
  font-size: 16px;
  letter-spacing: 0;
  color: var(--ink);
  text-shadow: none;
}

.food-sheet .close {
  position: static;
  flex: 0 0 auto;
  width: auto;
  height: auto;
  min-width: 0;
  min-height: 28px;
  padding: 0 8px;
  border: 2px solid var(--stroke);
  border-radius: 8px;
  background: var(--wood-face);
  color: var(--ink);
  box-shadow: 0 3px 0 var(--stroke);
  font-weight: 800;
  line-height: inherit;
}

.sheet-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.food-rule {
  width: 32px;
  min-width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid var(--stroke);
  background: var(--wood-face);
  font-weight: 800;
}

.food-picks {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.potion-pick-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.potion-pick-main,
.food-picks > .pick-cell > button {
  flex: 1;
  min-height: 44px;
  padding: 0 10px;
  border: 2px solid var(--stroke);
  border-radius: 10px;
  background: var(--wood-face);
  font-weight: 800;
  text-align: left;
}

.potion-pick-main.on,
.food-picks > .pick-cell > button.on {
  background: var(--accent-face);
}

.potion-help {
  width: 28px;
  min-height: 28px;
  border: 2px solid var(--stroke);
  border-radius: 50%;
  background: var(--wood-lite);
  font-weight: 900;
}

.food-bubble {
  position: fixed;
  z-index: calc(var(--z-sheet) + 4);
  width: 220px;
  padding: 8px 10px;
  border: 2px solid var(--stroke);
  border-radius: 10px;
  background: var(--wood-face);
  box-shadow: 0 4px 0 rgba(90, 48, 16, 0.12);
}

.food-bubble p,
.food-bubble small {
  margin: 4px 0 0;
}

@keyframes jackpot-spark {
  0% {
    opacity: 0;
    transform: scale(0.72);
  }
  28% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.18);
  }
}

@keyframes jackpot-line {
  0% {
    opacity: 0;
    transform: translateX(-50%) translateY(4px);
  }
  22% {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateX(-50%) translateY(-8px);
  }
}

@keyframes eat-glow {
  0% {
    box-shadow: 0 0 0 0 rgba(120, 210, 90, 0);
  }
  40% {
    box-shadow:
      inset 0 0 0 2px rgba(170, 235, 120, 0.95),
      0 0 10px 2px rgba(120, 210, 90, 0.7);
  }
  100% {
    box-shadow: none;
  }
}

@keyframes eat-float {
  0% {
    opacity: 0;
    transform: translateY(4px);
  }
  18% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(-12px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .row.eat-flash,
  .eat-float,
  .row.jackpot-flash,
  .face.jackpot::before,
  .face.jackpot::after,
  .jackpot-line,
  .row.queue-slide,
  .row.queue-enter {
    animation: none;
    transition: none;
  }
}

.worker-tile:has(.worker-new) {
  animation: fuse-tile-pop 0.55s ease-out;
}
@keyframes fuse-tile-pop {
  0% { transform: scale(0.9); box-shadow: 0 0 0 0 rgba(255, 212, 74, 0.85); }
  55% { transform: scale(1.04); box-shadow: 0 0 14px 3px rgba(255, 200, 60, 0.6); }
  100% { transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .worker-tile:has(.worker-new) {
    animation: none;
  }
}

.camp-lock-btn {
  padding: 4px 8px;
  border: 2px solid #7a4c18;
  border-radius: 999px;
  background: #f5e5c2;
  color: #4a280a;
  font-size: 11px;
  font-weight: 800;
}
.camp-lock-btn.on {
  opacity: 1;
  filter: none;
  border-color: #2f8f24;
  background: linear-gradient(180deg, #dff8c8, #a9e67c);
  color: #164c12;
}
</style>
