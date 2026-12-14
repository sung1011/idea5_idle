<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import { computed, onMounted, onUnmounted } from 'vue'
import {
  commissionRefreshRemainS,
  dailyCommissionBonusProgress,
  dailyCommissionViews,
} from '../sim/dailyCommissions'
import { useGameStore } from './gameStore'

const emit = defineEmits<{
  close: []
}>()

const game = useGameStore()
const rows = computed(() => dailyCommissionViews(game.save))
const bonus = computed(() => dailyCommissionBonusProgress(game.save))
const refreshRemain = computed(() => commissionRefreshRemainS(game.save))

function onKey(ev: KeyboardEvent) {
  if (ev.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="modal" role="presentation" @click.self="emit('close')">
      <section class="sheet" role="dialog" aria-modal="true" aria-label="部落日常委托">
        <header class="head">
          <div>
            <h2 class="title">部落日常委托</h2>
            <p class="sub">随做随领，领完自动补新单</p>
          </div>
          <button type="button" class="close" aria-label="关闭" @click="emit('close')">×</button>
        </header>

        <div class="bonus-banner">
          <div class="bonus-copy">
            <b>部落犒赏进度 · {{ bonus.step }} / {{ bonus.need }}</b>
            <span>每完成 {{ bonus.need }} 单额外加赠 <PaintedIcon name="gem" />{{ bonus.bonusDiamonds }}（累计已交 {{ bonus.completedTotal }} 单）</span>
          </div>
          <div class="bonus-dots" aria-hidden="true">
            <i v-for="n in bonus.need" :key="n" :class="{ lit: n <= bonus.step }" />
          </div>
        </div>

        <ul class="comm-list">
          <li v-for="row in rows" :key="row.id" class="comm-card" :class="{ ready: row.done }">
            <div class="comm-top">
              <b>{{ row.title }}</b>
              <span class="rewards">
                <em><PaintedIcon name="coin" />+{{ row.gold }}</em>
                <em><PaintedIcon name="gem" />+{{ row.diamonds }}</em>
                <em>酋长经验+{{ row.xp }}</em>
              </span>
            </div>
            <p class="comm-desc">{{ row.desc }}</p>
            <div class="comm-bottom">
              <div class="prog-wrap">
                <i class="prog-bar">
                  <b :style="{ width: Math.min(100, Math.round((row.current / Math.max(1, row.target)) * 100)) + '%' }" />
                </i>
                <span class="prog-num">{{ row.current }} / {{ row.target }}</span>
              </div>
              <button
                type="button"
                class="claim-btn"
                :class="{ ready: row.done }"
                :disabled="!row.done"
                @click="game.claimCommission(row.id)"
              >
                {{ row.done ? '领赏' : '进行中' }}
              </button>
            </div>
          </li>
        </ul>

        <footer class="foot">
          <button
            type="button"
            class="refresh-btn"
            :disabled="refreshRemain > 0"
            @click="game.refreshCommissions()"
          >
            {{ refreshRemain > 0 ? `免费换一批（${refreshRemain}s）` : '免费换一批' }}
          </button>
        </footer>
      </section>
    </div>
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
  width: min(480px, 100%);
  max-height: min(80vh, 660px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 16px calc(18px + var(--dock-height));
  border: 3px solid var(--gold-deep);
  border-radius: 16px 16px 12px 12px;
  background: var(--wood-face);
  box-shadow: 0 6px 0 var(--shadow);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.title {
  margin: 0;
  font-size: 18px;
}

.sub {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}

.close {
  flex: 0 0 auto;
  min-width: 32px;
  min-height: 32px;
}

.bonus-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 11px;
  border: 1.5px solid #c99749;
  border-radius: 12px;
  background: linear-gradient(180deg, #fff5dc 0%, #f5e2b5 100%);
}

.bonus-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bonus-copy b {
  font-size: 13px;
  color: #5a340e;
}

.bonus-copy span {
  font-size: 11px;
  font-weight: 700;
  color: #7c5222;
}

.bonus-dots {
  display: inline-flex;
  gap: 5px;
}

.bonus-dots i {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #9b6a28;
  background: rgba(255, 255, 255, 0.55);
}

.bonus-dots i.lit {
  border-color: #2f7d2b;
  background: #4ab544;
}

.comm-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.comm-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1.5px solid #d9c39b;
  border-radius: 12px;
  background: rgba(255, 252, 244, 0.92);
}

.comm-card.ready {
  border-color: #4f9e3a;
  background: linear-gradient(180deg, #f6ffe9 0%, #eaf9d5 100%);
}

.comm-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.comm-top b {
  font-size: 14px;
  color: #3f250d;
}

.rewards {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.rewards em {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(226, 193, 134, 0.38);
  color: #5b3813;
  font-style: normal;
  font-size: 11px;
  font-weight: 800;
}

.comm-desc {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: #654829;
}

.comm-bottom {
  display: flex;
  align-items: center;
  gap: 10px;
}

.prog-wrap {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.prog-bar {
  position: relative;
  flex: 1 1 auto;
  height: 10px;
  border-radius: 99px;
  background: rgba(90, 58, 20, 0.16);
  overflow: hidden;
}

.prog-bar b {
  display: block;
  height: 100%;
  background: var(--bar-fill-green);
}

.prog-num {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 800;
  color: #5c3d1b;
  font-variant-numeric: tabular-nums;
}

.claim-btn {
  flex: 0 0 auto;
  min-width: 68px;
  min-height: 32px;
  padding: 4px 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 900;
}

.claim-btn.ready {
  border-color: #2c7a24;
  background: linear-gradient(180deg, #52b846 0%, #378f2d 100%);
  color: #fff;
}

.foot {
  display: flex;
  justify-content: flex-end;
}

.refresh-btn {
  min-height: 34px;
  padding: 4px 14px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 800;
}
</style>
