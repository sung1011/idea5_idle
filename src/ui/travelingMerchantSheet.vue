<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed } from 'vue'
import { bankQty } from '../sim/bank'
import { ITEM_DEF } from '../sim/tables'
import type { ItemId } from '../sim/types'
import {
  merchantGoldShopViews,
  travelingMerchantGaps,
  travelingMerchantLine,
} from '../sim/travelingMerchant'
import { MERCHANT_FACE } from './merchantFace'
import { useGameStore } from './gameStore'

const emit = defineEmits<{ close: [] }>()
const game = useGameStore()

const order = computed(() => game.save.travelingMerchant.order)
const line = computed(() => travelingMerchantLine(game.save))
const gaps = computed(() => travelingMerchantGaps(game.save))
const gapText = computed(() => gaps.value.map((gap) => `${ITEM_DEF[gap.itemId].label}×${gap.short}`).join('、'))
const canDeliver = computed(() => !!order.value && gaps.value.length === 0)
const buttonLabel = computed(() => (canDeliver.value ? '交付' : `还差 ${gapText.value}`))
const goldGoods = computed(() => merchantGoldShopViews(game.save))

function haveOf(itemId: ItemId): number {
  return bankQty(game.save, itemId)
}

function shortOf(itemId: ItemId, qty: number): number {
  return Math.max(0, qty - haveOf(itemId))
}

function onDeliver() {
  if (!canDeliver.value) return
  game.deliverTravelingMerchant()
  emit('close')
}
</script>

<template>
  <div v-if="order" class="mask" role="dialog" aria-modal="true" aria-label="限时商人">
    <button type="button" class="close" aria-label="关闭" @click="emit('close')">×</button>
    <header class="merchant">
      <span class="portrait" :style="{ background: MERCHANT_FACE.tone }" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path v-for="(d, index) in MERCHANT_FACE.paths" :key="`p-${index}`" :d="d" fill="#fff8ee" />
          <path v-for="(d, index) in MERCHANT_FACE.marks" :key="`m-${index}`" :d="d" :fill="MERCHANT_FACE.tone" />
        </svg>
      </span>
      <p class="speech">{{ line }}</p>
    </header>
    <article class="order">
      <h2>收购</h2>
      <ul>
        <li v-for="row in order.lines" :key="row.itemId">
          <b>{{ ITEM_DEF[row.itemId].label }} ×{{ row.qty }}</b>
          <small v-if="shortOf(row.itemId, row.qty) > 0">还差 {{ shortOf(row.itemId, row.qty) }}</small>
          <small v-else>已备齐</small>
        </li>
      </ul>
    </article>
    <section class="gold-shop" aria-label="金币精选货架">
      <div class="shop-head">
        <h2>金币精选货架</h2>
        <span>当前 <PaintedIcon name="coin" /> {{ game.save.gold }}</span>
      </div>
      <ul class="shop-grid">
        <li v-for="good in goldGoods" :key="good.id" class="shop-item" :class="{ sold: good.left <= 0 }">
          <div class="shop-copy">
            <b>{{ good.title }} <small>剩{{ good.left }}/{{ good.limitPerVisit }}</small></b>
            <span>{{ good.detail }}</span>
          </div>
          <button
            type="button"
            class="shop-buy"
            :disabled="!good.affordable"
            @click="game.buyMerchantGoldGood(good.id)"
          >
            <template v-if="good.left <= 0">售罄</template><template v-else><PaintedIcon name="coin" /> {{ good.priceGold }}</template>
          </button>
        </li>
      </ul>
    </section>
    <footer>
      <p class="reward">钻石 ×{{ order.diamonds }}</p>
      <button type="button" class="deliver" :disabled="!canDeliver" @click="onDeliver">
        {{ buttonLabel }}
      </button>
    </footer>
  </div>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  z-index: 40;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: calc(18px + env(safe-area-inset-top)) 16px calc(20px + env(safe-area-inset-bottom));
  background:
    radial-gradient(circle at 50% 0, rgba(255, 236, 196, 0.35), transparent 42%),
    linear-gradient(180deg, #3a2414 0%, #24160c 40%, #1a1208 100%);
  color: #fff6e0;
}

.close {
  position: absolute;
  top: calc(10px + env(safe-area-inset-top));
  right: 12px;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 50%;
  background: #8a3a2a;
  color: #fff8ee;
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
}

.merchant {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 24px;
}

.portrait {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 78px;
  height: 78px;
  border: 4px solid #f4ead2;
  border-radius: 50%;
  box-shadow:
    0 0 0 3px #5c3a1e,
    inset 0 0 0 2px rgba(255, 248, 230, 0.55);
}

.portrait svg {
  width: 54px;
  height: 54px;
}

.speech {
  margin: 0;
  padding: 10px 14px;
  border-radius: 14px 14px 14px 4px;
  background: #f6efe2;
  color: #3a2414;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.4;
}

.order,
.gold-shop {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border: 3px solid #5c3a1e;
  border-radius: 16px;
  background: #f3e2c0;
  color: #3a2414;
}

.order h2,
.shop-head h2 {
  margin: 0;
  font-size: 15px;
}

.shop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.shop-head span {
  font-size: 12px;
  font-weight: 900;
  color: #7c4b14;
}

.order ul,
.shop-grid {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.order li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 10px;
  background: rgba(255, 248, 230, 0.72);
}

.order small {
  color: #8a3a2a;
  font-weight: 800;
}

.shop-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(255, 249, 234, 0.85);
}

.shop-item.sold {
  opacity: 0.6;
}

.shop-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.shop-copy b {
  font-size: 13px;
}

.shop-copy b small {
  margin-left: 4px;
  color: #845826;
  font-size: 11px;
  font-weight: 800;
}

.shop-copy span {
  font-size: 11px;
  font-weight: 700;
  color: #6b4c2a;
}

.shop-buy {
  flex: 0 0 auto;
  min-width: 78px;
  min-height: 32px;
  padding: 4px 10px;
  border: 1.5px solid #9e6514;
  border-radius: 10px;
  background: linear-gradient(180deg, #f3b33a 0%, #cf8416 100%);
  color: #2c1704;
  font-size: 12px;
  font-weight: 900;
}

.shop-buy:disabled {
  border-color: #8d8274;
  background: #b8afa2;
  color: #5b5349;
}

footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: auto;
}

.reward {
  margin: 0;
  text-align: center;
  font-size: 17px;
  font-weight: 900;
}

.deliver {
  min-height: 46px;
  border: none;
  border-radius: 12px;
  background: #1f7a4a;
  color: #fff8ee;
  font-size: 16px;
  font-weight: 900;
}

.deliver:disabled {
  background: #8a837a;
  color: #fff6e0;
}
</style>
