<script setup lang="ts">
import { computed, ref } from 'vue'
import { claimableDailyCommissionCount, DAILY_COMMISSION_SLOT_COUNT } from '../sim/dailyCommissions'
import { travelingMerchantActive, travelingMerchantRemainS } from '../sim/travelingMerchant'
import DailyCommissionSheet from './dailyCommissionSheet.vue'
import { MERCHANT_FACE } from './merchantFace'
import TravelingMerchantSheet from './travelingMerchantSheet.vue'
import { useGameStore } from './gameStore'

const game = useGameStore()
const open = ref(false)
const commissionOpen = ref(false)

const active = computed(() => travelingMerchantActive(game.save))
const unseen = computed(() => active.value && game.save.travelingMerchant.unseen)
const remain = computed(() => travelingMerchantRemainS(game.save))
const clock = computed(() => formatActivityClock(remain.value))
const readyCommissions = computed(() => claimableDailyCommissionCount(game.save))

function formatActivityClock(remainS: number): string {
  const safe = Math.max(0, Math.floor(remainS))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  if (h > 0) return `${h}:${mm}:${ss}`
  return `${mm}:${ss}`
}

function onOpen() {
  if (!active.value) return
  game.markTravelingMerchantSeen()
  open.value = true
}
</script>

<template>
  <div class="activity-bar" aria-label="工坊活动">
    <button
      type="button"
      class="act comm-act"
      :class="{ ready: readyCommissions > 0 }"
      aria-label="部落日常委托"
      @click="commissionOpen = true"
    >
      <span class="face comm-face">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 4h10a2 2 0 0 1 2 2v13l-3.5-2-3.5 2-3.5-2L5 19V6a2 2 0 0 1 2-2z" fill="#fff8ee" />
          <path d="M9 9h6M9 12.5h4" stroke="#8c4f19" stroke-width="2" stroke-linecap="round" />
        </svg>
        <i v-if="readyCommissions > 0" class="dot" />
      </span>
      <span class="comm-label">
        委托
        <em>{{ readyCommissions > 0 ? `可领${readyCommissions}` : `${DAILY_COMMISSION_SLOT_COUNT}单` }}</em>
      </span>
    </button>
    <button v-if="active" type="button" class="act" aria-label="限时商人" @click="onOpen">
      <span class="face" :style="{ background: MERCHANT_FACE.tone }">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-for="(d, index) in MERCHANT_FACE.paths" :key="`p-${index}`" :d="d" fill="#fff8ee" />
          <path v-for="(d, index) in MERCHANT_FACE.marks" :key="`m-${index}`" :d="d" :fill="MERCHANT_FACE.tone" />
        </svg>
        <i v-if="unseen" class="dot" />
      </span>
      <span class="clock">{{ clock }}</span>
    </button>
  </div>
  <DailyCommissionSheet v-if="commissionOpen" @close="commissionOpen = false" />
  <TravelingMerchantSheet v-if="open && active" @close="open = false" />
</template>

<style scoped>
.activity-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 52px;
  height: 52px;
  min-height: 52px;
  max-height: 52px;
  padding: 0 4px;
  overflow: hidden;
}

.act {
  display: inline-flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  width: auto;
  height: 40px;
  min-height: 40px;
  padding: 3px 10px 3px 4px;
  border: 2px solid rgba(238, 192, 108, 0.65);
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(46, 28, 14, 0.82) 0%, rgba(24, 14, 6, 0.88) 100%);
  box-shadow:
    0 3px 8px rgba(0, 0, 0, 0.38),
    inset 0 1px 0 rgba(255, 242, 204, 0.28);
}

.comm-act.ready {
  border-color: #7be068;
  background: linear-gradient(180deg, rgba(39, 92, 31, 0.92) 0%, rgba(20, 54, 16, 0.95) 100%);
}

.face {
  position: relative;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 2px solid #f6e8c8;
  border-radius: 50%;
  box-shadow:
    0 0 0 2px #382110,
    inset 0 0 0 1px rgba(255, 255, 255, 0.65);
}

.comm-face {
  background: linear-gradient(180deg, #d7852b 0%, #9e5314 100%);
}

.face svg {
  width: 21px;
  height: 21px;
  display: block;
}

.dot {
  position: absolute;
  top: -2px;
  right: -2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px #f6efe2;
}

.comm-label {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  color: #fff3cf;
  font-size: 12px;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 1px 2px #120a04;
}

.comm-label em {
  color: #ffe28a;
  font-style: normal;
  font-size: 11px;
  font-weight: 800;
}

.comm-act.ready .comm-label em {
  color: #b7ff9e;
}

.clock {
  color: #ffe8a6;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0.02em;
  text-shadow: 0 1px 2px #120a04;
}
</style>
