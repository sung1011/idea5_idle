<script setup lang="ts">
import PaintedIcon from './paintedIcon.vue'
import CombatAttrIcon from './combatAttrIcon.vue'
import { splitRewardTokens } from './paintedIcons'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { workerMatchesWeakness } from '../sim/combatAttrs'
import { COMBAT_ATTR_LABEL } from '../sim/combatAttrs'
import { beastHud, formatBeastDuration, takeBeastFx } from '../sim/beastPvp'
import { allMobilizeCandidates, mobilizationView, workerMobilizeStatus } from '../sim/mobilize'
import { beastMobilization } from '../sim/mobilizeQuery'
import { beastDailyMilestoneViews, beastTodayChallengeCount } from '../sim/pvpDailyMilestones'
import type { Worker } from '../sim/types'
import ActButton from './actButton.vue'
import BeastIcon from './beastIcon.vue'
import CombatPickSheet from './combatPickSheet.vue'
import RankBoard from './rankBoard.vue'
import { useGameStore } from './gameStore'

const game = useGameStore()
const picked = ref<string[]>([])
const pickOpen = ref(false)
const staminaOpen = ref(false)
const flash = ref('')
let flashTimer = 0

const hud = computed(() => {
  void game.save.elapsedS
  void game.save.beastPvp?.hp
  void game.save.beastPvp?.fight?.elapsedMs
  void game.save.beastPvp?.fight?.cowerMs
  return beastHud(game.save, Date.now())
})

const candidates = computed(() => {
  const weakness = hud.value.weakness
  return [...allMobilizeCandidates(game.save)].sort((a, b) => {
    const ap = workerMobilizeStatus(game.save, a).pickable ? 0 : 1
    const bp = workerMobilizeStatus(game.save, b).pickable ? 0 : 1
    if (ap !== bp) return ap - bp
    const am = workerMatchesWeakness(a.combatAttrs, [weakness]) ? 0 : 1
    const bm = workerMatchesWeakness(b.combatAttrs, [weakness]) ? 0 : 1
    return am - bm || a.id.localeCompare(b.id)
  })
})

const beastRally = computed(() => mobilizationView(game.save, beastMobilization(game.save)))
const beastMilestones = computed(() => beastDailyMilestoneViews(game.save))
const todayChallenges = computed(() => beastTodayChallengeCount(game.save))

const hpPct = computed(() => {
  if (hud.value.killed || hud.value.hpMax <= 0) return 0
  return Math.max(0, Math.min(100, (hud.value.hp / hud.value.hpMax) * 100))
})

const staminaPct = computed(() => Math.round((hud.value.stamina / hud.value.staminaMax) * 100))
const cowerSec = computed(() => Math.ceil(hud.value.cowerMs / 1000))
const cowerPct = computed(() =>
  hud.value.cowerTotalMs > 0 ? Math.max(0, Math.min(100, (hud.value.cowerMs / hud.value.cowerTotalMs) * 100)) : 0,
)
const staminaBubble = computed(() => {
  if (hud.value.stamina >= hud.value.staminaMax) return '已满'
  return `${formatBeastDuration(hud.value.staminaNextS)} 后 +1、${formatBeastDuration(hud.value.staminaFullS)} 后回满`
})

function markCounter(worker: Worker): string | null {
  return workerMatchesWeakness(worker.combatAttrs, [hud.value.weakness]) ? '克制' : null
}

function canSend(worker: Worker): boolean {
  return workerMobilizeStatus(game.save, worker).pickable && hud.value.stamina >= hud.value.staminaCost
}

function openPick() {
  if (hud.value.killed || hud.value.fighting || beastRally.value) return
  if (hud.value.stamina < hud.value.staminaCost) return
  picked.value = []
  pickOpen.value = true
}

function togglePick(worker: Worker) {
  if (!workerMobilizeStatus(game.save, worker).pickable) return
  if (picked.value.includes(worker.id)) picked.value = picked.value.filter((row) => row !== worker.id)
  else if (picked.value.length < 3) picked.value = [...picked.value, worker.id]
}

function confirmPick() {
  const ids = picked.value.slice()
  pickOpen.value = false
  picked.value = []
  if (!ids.length) return
  const result = game.startBeastFight(ids)
  if (result.ok && !result.mobilized) pulse('hit')
}

function pulse(kind: string) {
  flash.value = kind
  window.clearTimeout(flashTimer)
  flashTimer = window.setTimeout(() => {
    flash.value = ''
  }, 280)
}

function onDodge() {
  const result = game.beastDodge()
  if (result.ok) pulse('dodge')
}

function onInterrupt() {
  const result = game.beastInterrupt()
  if (result.ok) pulse('break')
}

function onCower() {
  const result = game.beastCower()
  if (result.ok) pulse('cower-flash')
}

function pumpFx() {
  for (const fx of takeBeastFx()) pulse(fx.tone)
}

const fxTimer = window.setInterval(pumpFx, 120)

onMounted(() => {
  game.setBeastPanelActive(true)
})

onUnmounted(() => {
  window.clearInterval(fxTimer)
  window.clearTimeout(flashTimer)
  game.setBeastPanelActive(false)
  game.settleBeastLeave()
})
</script>

<template>
  <div class="beast">
    <header class="beast-head" :class="flash">
      <BeastIcon class="mark" :kind="hud.kind" />
      <div>
        <h3>{{ hud.name }}</h3>
        <p>{{ hud.blurb }}</p>
      </div>
      <ActButton class="auto" icon="check" kind="minor" @click="game.setBeastAuto(!hud.auto)">
        {{ hud.auto ? '自动开' : '自动' }}
      </ActButton>
    </header>

    <div class="hp" :class="{ dead: hud.killed, near: hud.nearLine }">
      <div class="hp-fill" :style="{ width: `${hpPct}%` }" />
    </div>
    <p class="meta">
      <template v-if="hud.killed">已被猎杀 · 日结 {{ formatBeastDuration(hud.dayRemainS) }}</template>
      <template v-else>
        血量 {{ hud.hpText }} · 弱点 <CombatAttrIcon :attr="hud.weakness" /> {{ COMBAT_ATTR_LABEL[hud.weakness] }}
        <span v-if="hud.nearLine"> · 接近阶段线</span>
      </template>
    </p>
    <p v-if="hud.telegraph" class="tele">
      {{ hud.telegraph.label }}
      <span class="tele-bar"><i :style="{ width: `${Math.round(hud.telegraph.ratio * 100)}%` }" /></span>
    </p>

    <div v-if="!hud.fighting && beastRally" class="rally-bar">
      <span class="rally-status">{{ beastRally.statusText }}</span>
      <div class="rally-acts">
        <button
          v-if="beastRally.readyHold"
          type="button"
          class="rally-btn force"
          @click="game.launchBeastMobilization()"
        >开战</button>
        <button
          v-if="beastRally.hasStationWorker"
          type="button"
          class="rally-btn force"
          @click="game.forceMobilize(beastRally.id)"
        >强征</button>
        <button
          type="button"
          class="rally-btn cancel"
          @click="game.cancelMobilize(beastRally.id)"
        >取消</button>
      </div>
    </div>

    <ActButton
      v-if="!hud.fighting"
      icon="raid"
      kind="primary"
      tone="combat"
      :cost="`${hud.staminaCost} 体力`"
      :disabled="hud.killed || hud.stamina < hud.staminaCost || !!beastRally"
      @click="openPick"
    >
      开始挑战
    </ActButton>

    <div v-if="hud.fighting" class="crew">
      <div v-for="row in hud.workers" :key="row.id" class="fighter">
        <b>{{ row.name }}</b>
        <span class="mini"><i :style="{ width: `${Math.max(0, Math.round((row.hp / Math.max(1, row.hpMax)) * 100))}%` }" /></span>
      </div>
    </div>

    <p v-if="hud.fighting && hud.cowerMs > 0" class="cower" role="status">
      <b>畏缩中</b>
      <span>受到的伤害 -50% · 打出的伤害 -30%</span>
      <strong>{{ cowerSec }} 秒</strong>
      <i class="cower-bar"><em :style="{ width: `${cowerPct}%` }" /></i>
    </p>

    <div v-if="hud.fighting" class="reacts">
      <ActButton icon="raid" kind="primary" tone="combat" :disabled="!hud.canInterrupt" @click="onInterrupt">打断</ActButton>
      <ActButton icon="shield" kind="primary" tone="combat" :disabled="!hud.canDodge" @click="onDodge">闪避</ActButton>
      <ActButton icon="cower" kind="primary" tone="combat" :disabled="!hud.canCower" @click="onCower">畏缩</ActButton>
    </div>
    <div v-if="!hud.fighting" class="stamina" :class="{ open: staminaOpen }">
      <button type="button" class="meter" :aria-expanded="staminaOpen" :aria-label="`困兽体力 ${hud.stamina}/${hud.staminaMax}`" @click="staminaOpen = !staminaOpen">
        <i class="fill" :style="{ width: `${staminaPct}%` }" />
        <span>体力 {{ hud.stamina }}/{{ hud.staminaMax }}</span>
      </button>
      <p v-if="staminaOpen" class="bubble">{{ staminaBubble }}</p>
    </div>

    <section class="daily-chests" aria-label="今日困兽讨伐宝箱">
      <div class="chest-head">
        <b>今日讨伐宝箱 · 即领兽材</b>
        <span>今日已战 {{ todayChallenges }} 场（兽材可在烹饪/炼金做传奇料理）</span>
      </div>
      <div class="chest-grid">
        <button
          v-for="m in beastMilestones"
          :key="m.tier"
          type="button"
          class="chest-btn"
          :class="{ ready: m.claimable, done: m.claimed }"
          :disabled="!m.claimable"
          @click="game.claimBeastMilestone(m.tier)"
        >
          <b><PaintedIcon :name="m.claimed ? 'check' : 'gift'" /> {{ m.title }}</b>
          <small><template v-for="(tk, ti) in splitRewardTokens(m.rewardLabel)" :key="ti"><PaintedIcon v-if="tk.kind === 'icon'" :name="tk.name" /><template v-else>{{ tk.text }}</template></template></small>
          <em>{{ m.claimed ? '已领' : m.claimable ? '点击开箱' : `${Math.min(m.current, m.need)}/${m.need}` }}</em>
        </button>
      </div>
    </section>

    <section class="board" aria-label="本组输出排行">
      <h3>本组输出 · 日结 {{ formatBeastDuration(hud.dayRemainS) }} · 你第 {{ hud.rank }} 名</h3>
      <RankBoard
        label="本组输出排行"
        :rows="hud.board.map((row) => ({
          id: row.id,
          name: row.name,
          avatarId: row.avatarId,
          rank: row.rank,
          score: row.damage,
          self: row.self,
        }))"
      />
    </section>

    <section class="recent" aria-label="最近">
      <h3>最近</h3>
      <p v-if="!hud.recent.length" class="empty">还没有人出手</p>
      <ul v-else>
        <li v-for="(row, index) in hud.recent" :key="`${row.atS}-${index}`">{{ row.text }}</li>
      </ul>
    </section>

    <CombatPickSheet
      :open="pickOpen"
      :max="3"
      :candidates="candidates"
      :picked="picked"
      :runes="{}"
      mode="start"
      title-text="派去困兽"
      confirm-text="开始挑战"
      note-text="最多 3 人。克制当前弱点的伤害翻倍。"
      :show-runes="false"
      :show-assist="false"
      :can-pick="canSend"
      :recommend-label="markCounter"
      talent-scene="beast"
      @close="pickOpen = false"
      @confirm="confirmPick"
      @toggle="togglePick"
    />
  </div>
</template>

<style scoped>
.beast {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.beast-head {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  border: 2px solid rgba(72, 34, 14, 0.72);
  border-radius: 14px;
  background: var(--parchment-face);
  box-shadow:
    0 3px 0 var(--stroke-deep),
    inset 0 1.5px 0 rgba(255, 253, 242, 0.85);
}
.auto {
  margin-left: auto;
}
.beast-head.hit,
.beast-head.hurt,
.beast-head.break,
.beast-head.dodge,
.beast-head.cower-flash {
  animation: flash 280ms ease;
}
.mark {
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
  padding: 7px;
  border: 2px solid #42140c;
  border-radius: 13px;
  background: radial-gradient(circle at 50% 32%, #cc3a28 0%, #72160e 100%);
  color: #fff0cc;
  box-shadow:
    0 2.5px 0 #2e0a04,
    inset 0 1px 0 rgba(255, 208, 180, 0.5);
}
.beast-head h3,
.board h3,
.recent h3 {
  margin: 0;
  font-size: 17px;
  letter-spacing: 0.04em;
}
.beast-head p,
.meta,
.empty {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.45;
}
.hp,
.stam,
.mini,
.tele-bar {
  position: relative;
  overflow: hidden;
  height: 16px;
  border-radius: 999px;
  background: linear-gradient(180deg, #2d180c 0%, #482814 100%);
  border: 2px solid var(--gold);
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.48);
}
.hp-fill,
.stam-fill,
.mini i,
.tele-bar i {
  display: block;
  height: 100%;
  background: var(--bar-sheen), linear-gradient(90deg, #ff7458 0%, #d83226 60%, #9e1812 100%);
}
.stam-fill {
  background: var(--copper);
}
.mini {
  height: 8px;
  border-width: 1px;
}
.mini i {
  background: var(--moss);
}
.hp.dead .hp-fill {
  width: 0 !important;
}
.stam span,
.tele {
  position: relative;
  z-index: 1;
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink);
}
.stam {
  height: auto;
  background: transparent;
  border: none;
}
.stam-fill {
  height: 10px;
  border-radius: 999px;
}
.cower {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 4px 8px;
  align-items: center;
  margin: 0;
  padding: 8px 10px 10px;
  border: 2px solid #8a5a12;
  border-radius: 10px;
  background: var(--accent-face);
  color: #4a2c08;
  font-size: 13px;
  font-weight: 800;
}
.cower strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.cower-bar {
  grid-column: 1 / -1;
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(74, 44, 8, 0.18);
}
.cower-bar em {
  display: block;
  height: 100%;
  background: #8a3b12;
}
.reacts {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
}
.reacts :deep(button.act) {
  width: 100%;
}
.auto {
  align-self: flex-end;
}
.stamina {
  position: relative;
}
.meter {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 28px;
  overflow: hidden;
}
.meter .fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  background: var(--moss);
}
.meter span,
.bubble {
  position: relative;
  z-index: 1;
  font-size: 12px;
}
.bubble {
  margin: 4px 0 0;
}
.crew {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fighter {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 8px;
  align-items: center;
}
.recent ul {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}
.recent li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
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

.daily-chests {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1.5px solid #c99d55;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(255, 249, 232, 0.96), rgba(244, 229, 196, 0.92));
}

.chest-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
}

.chest-head b {
  color: #54320f;
}

.chest-head span {
  color: #7c5426;
  font-size: 11px;
  font-weight: 800;
}

.chest-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.chest-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 6px 4px;
  border: 1.5px solid #cbb183;
  border-radius: 10px;
  background: #fffaf0;
  color: #4d3113;
  text-align: center;
}

.chest-btn b {
  font-size: 11.5px;
}

.chest-btn small {
  font-size: 10px;
  font-weight: 700;
  color: #755027;
  line-height: 1.25;
}

.chest-btn em {
  font-style: normal;
  font-size: 10px;
  font-weight: 900;
  color: #8a6a43;
}

.chest-btn.ready {
  border-color: #2f8728;
  background: linear-gradient(180deg, #efffe6 0%, #d4f7c2 100%);
  box-shadow: 0 2px 0 rgba(47, 135, 40, 0.3);
}

.chest-btn.ready em {
  color: #216e1b;
}

.chest-btn.done {
  opacity: 0.62;
  background: #ebe3d2;
}

.chest-btn:disabled:not(.done) {
  opacity: 0.9;
  color: #4a2a0c;
}

.meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  color: #4a280a;
  font-weight: 800;
}

@keyframes flash {
  50% {
    filter: brightness(1.35);
  }
}

@media (prefers-reduced-motion: reduce) {
  * {
    animation: none !important;
  }
}
</style>
