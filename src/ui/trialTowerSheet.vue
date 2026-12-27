<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  canSweepTrialTower,
  currentTrialAffixes,
  evaluateTrialTeamScore,
  hydrateTrialTower,
  isTrialTowerUnlocked,
  TRIAL_TOWER_TEAM_MAX,
  TRIAL_TOWER_UNLOCK_LEVEL,
  trialFloorPreview,
  trialWorkerPower,
} from '../sim/trialTower'
import { workerEmblemsOf } from '../sim/emblems'
import { workerShortName } from './workerGroups'
import CombatAttrIcon from './combatAttrIcon.vue'
import PaintedIcon from './paintedIcon.vue'
import WorkerAvatar from './workerAvatar.vue'
import { splitRewardTokens } from './paintedIcons'
import { useGameStore } from './gameStore'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const game = useGameStore()
const pickedIds = ref<string[]>([])

const unlocked = computed(() => isTrialTowerUnlocked(game.save))
const state = computed(() => hydrateTrialTower(game.save))
const nextFloor = computed(() => state.value.highestFloor + 1)
const affixes = computed(() => currentTrialAffixes(Date.now()))
const preview = computed(() => trialFloorPreview(nextFloor.value, Date.now()))
const canSweep = computed(() => canSweepTrialTower(game.save, Date.now()))

const candidates = computed(() =>
  [...game.save.workers]
    .filter((w) => w.hp > 0)
    .sort((a, b) => trialWorkerPower(b) - trialWorkerPower(a)),
)

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    // 默认预选战力最高的 3 名存活苦工，降低点击成本
    const aliveSet = new Set(candidates.value.map((w) => w.id))
    const valid = pickedIds.value.filter((id) => aliveSet.has(id))
    if (!valid.length) {
      pickedIds.value = candidates.value.slice(0, TRIAL_TOWER_TEAM_MAX).map((w) => w.id)
    } else {
      pickedIds.value = valid
    }
  },
  { immediate: true },
)

const pickedWorkers = computed(() =>
  pickedIds.value
    .map((id) => game.save.workers.find((w) => w.id === id))
    .filter((w): w is (typeof game.save.workers)[number] => !!w && w.hp > 0),
)

const teamEval = computed(() => evaluateTrialTeamScore(pickedWorkers.value, preview.value, Date.now()))

function toggleWorker(id: string) {
  if (pickedIds.value.includes(id)) {
    pickedIds.value = pickedIds.value.filter((x) => x !== id)
    return
  }
  if (pickedIds.value.length >= TRIAL_TOWER_TEAM_MAX) return
  pickedIds.value = [...pickedIds.value, id]
}

function onChallenge() {
  if (!pickedIds.value.length) return
  game.challengeTrialTower(pickedIds.value)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal" role="dialog" aria-modal="true" aria-label="部落试炼塔" @click.self="emit('close')">
      <section class="sheet">
        <header>
          <h3><PaintedIcon name="tower" /> 部落试炼塔 · 最高 {{ state.highestFloor }} 层</h3>
          <button type="button" class="close" @click="emit('close')">关闭</button>
        </header>

        <div class="affix-bar" aria-label="本周环境词缀">
          <span class="bar-tag">本周词缀</span>
          <div class="affix-list">
            <span v-for="af in affixes" :key="af.id" class="affix-pill">
              <b>{{ af.name }}</b> · {{ af.desc }}
            </span>
          </div>
        </div>

        <div v-if="!unlocked" class="lock-box">
          酋长达到 {{ TRIAL_TOWER_UNLOCK_LEVEL }} 级解锁部落试炼塔（当前 {{ game.save.knightLevel }} 级）。
        </div>

        <template v-else>
          <div class="floor-card" :class="{ milestone: preview.isMilestone }">
            <div class="floor-top">
              <strong>{{ preview.bossName }}</strong>
              <span class="power-need">建议评估 {{ preview.recommendPower }}</span>
            </div>
            <p class="weak-row">
              弱点
              <CombatAttrIcon v-for="attr in preview.weaknesses" :key="attr" :attr="attr" />
              <span class="reward-line">
                首通：
                <template v-for="(tk, ti) in splitRewardTokens(preview.rewardText)" :key="ti">
                  <PaintedIcon v-if="tk.kind === 'icon'" :name="tk.name" />
                  <template v-else>{{ tk.text }}</template>
                </template>
              </span>
            </p>
            <div class="eval-bar" :class="{ pass: teamEval.score >= preview.recommendPower }">
              <span>当前配队评估：<b>{{ teamEval.score }}</b> / {{ preview.recommendPower }}</span>
              <small>弱点命中 {{ teamEval.matchedWeak }} · 词缀共鸣 {{ teamEval.favoredHits }} 人</small>
            </div>
            <div class="actions">
              <button
                type="button"
                class="go-btn"
                :disabled="!pickedWorkers.length"
                @click="onChallenge"
              >
                <PaintedIcon name="sword" /> 挑战第 {{ nextFloor }} 层
              </button>
              <button
                type="button"
                class="sweep-btn"
                :disabled="!canSweep"
                @click="game.sweepTrialTower()"
              >
                <PaintedIcon name="gift" /> {{ canSweep ? '每日扫荡' : state.highestFloor > 0 ? '今日已扫荡' : '首通后可扫荡' }}
              </button>
            </div>
          </div>

          <p v-if="state.lastReport" class="report">
            <template v-for="(tk, ti) in splitRewardTokens(state.lastReport)" :key="ti">
              <PaintedIcon v-if="tk.kind === 'icon'" :name="tk.name" />
              <template v-else>{{ tk.text }}</template>
            </template>
          </p>

          <div class="pick-head">
            <span>选择出战苦工（{{ pickedIds.length }}/{{ TRIAL_TOWER_TEAM_MAX }}）</span>
            <small>重铸粉 {{ game.save.emblemDust ?? 0 }} · 血统锁定符 {{ game.save.bloodlineLocks ?? 0 }}</small>
          </div>
          <ul class="worker-grid">
            <li v-for="w in candidates" :key="w.id">
              <button
                type="button"
                class="w-btn"
                :class="{ on: pickedIds.includes(w.id) }"
                @click="toggleWorker(w.id)"
              >
                <WorkerAvatar :race="w.race" :worker-id="w.id" :quality="w.qualityTier" size="sm" />
                <span class="w-info">
                  <b>{{ workerShortName(w) }}</b>
                  <small>战力 {{ trialWorkerPower(w) }}<template v-if="workerEmblemsOf(w).length"> · 徽{{ workerEmblemsOf(w).length }}</template></small>
                </span>
              </button>
            </li>
          </ul>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 12px;
  background: rgba(24, 12, 4, 0.64);
}
.sheet {
  width: min(440px, 100%);
  max-height: 86dvh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 3px solid var(--stroke);
  border-radius: 16px;
  background: var(--parchment-face);
  color: var(--ink);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
header h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
  color: #4a260a;
}
.close {
  padding: 4px 10px;
  border: 2px solid var(--stroke);
  border-radius: 8px;
  background: #f0dfb8;
  color: #4a260a;
  font-weight: 800;
}
.affix-bar {
  padding: 8px;
  border: 1.5px solid #b5843a;
  border-radius: 10px;
  background: rgba(255, 244, 214, 0.72);
}
.bar-tag {
  display: inline-block;
  margin-bottom: 4px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #5a3414;
  color: #fff3d2;
  font-size: 10px;
  font-weight: 800;
}
.affix-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
}
.lock-box {
  padding: 18px 12px;
  border: 2px dashed #b5843a;
  border-radius: 12px;
  text-align: center;
  font-weight: 700;
  color: #6a4420;
}
.floor-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 2px solid #8a5620;
  border-radius: 12px;
  background: linear-gradient(180deg, #fff8e4 0%, #f1ddb2 100%);
}
.floor-card.milestone {
  border-color: #d48814;
  box-shadow: inset 0 0 0 1px rgba(255, 212, 74, 0.65);
}
.floor-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.power-need {
  font-size: 12px;
  font-weight: 800;
  color: #8a3a14;
}
.weak-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin: 0;
  font-size: 12px;
}
.reward-line {
  margin-left: auto;
  font-weight: 700;
  color: #5c3610;
}
.eval-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(180, 48, 32, 0.12);
  color: #8a2016;
  font-size: 12px;
}
.eval-bar.pass {
  background: rgba(54, 152, 46, 0.16);
  color: #1f6a1a;
}
.actions {
  display: flex;
  gap: 8px;
}
.go-btn,
.sweep-btn {
  flex: 1;
  padding: 8px 10px;
  border: 2px solid #3a2208;
  border-radius: 10px;
  font-weight: 800;
  font-size: 13px;
}
.go-btn {
  background: linear-gradient(180deg, #62c846 0%, #318a22 100%);
  color: #fff;
}
.sweep-btn {
  background: linear-gradient(180deg, #ffd45a 0%, #de8e1a 100%);
  color: #3a1e04;
}
.go-btn:disabled,
.sweep-btn:disabled {
  opacity: 0.5;
}
.report {
  margin: 0;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(74, 42, 14, 0.1);
  font-size: 12px;
  line-height: 1.4;
}
.pick-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 800;
  color: #5a3414;
}
.worker-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.w-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border: 2px solid #b58d52;
  border-radius: 10px;
  background: #fdf4dc;
  color: #3a2008;
  text-align: left;
}
.w-btn.on {
  opacity: 1;
  filter: none;
  border-color: #2f8f24;
  background: #e2f8cf;
  box-shadow: 0 0 0 1px #2f8f24;
}
.w-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: 12px;
}
.w-info small {
  font-size: 10px;
  color: #6a4c28;
}
</style>
