<script setup lang="ts">
import { computed, ref } from 'vue'
import ActButton from './actButton.vue'
import ActChargeBar from './actChargeBar.vue'
import CombatAttrIcon from './combatAttrIcon.vue'
import HpBar from './hpBar.vue'
import PlayerAvatar from './playerAvatar.vue'
import ModeHelpSheet from './modeHelpSheet.vue'
import { raidSlotLabel, raidSlotPress, treasureRaidHud, type SlotSheet } from './treasureRaidHud'
import { useFrameNow, visualStationProgress } from './visualProgress'
import { allMobilizeCandidates, mobilizationView, workerMobilizeStatus } from '../sim/mobilize'
import { treasureMobilization } from '../sim/mobilizeQuery'
import {
  BOUNTY_TARGETS,
  TREASURE_BOUNTY_COST,
  TREASURE_FORTIFY_COST,
  TREASURE_TRAP_COST,
  fortifyRemainS,
  trapRemainS,
  TREASURE_KINDS,
  TREASURE_LABEL,
  TREASURE_RAID_CAP,
  TREASURE_REFRESH_COST,
  TREASURE_REFRESH_SAND_COST,
  TREASURE_REINFORCE_COST,
  TREASURE_SCOUT_COST,
  bountyButtonLabel,
  bountyTargetLabel,
  isLegacyTreasureMine,
  jewelShortTip,
  mineDigReadout,
  mineDigSpeedLabel,
  mineFullyRevealed,
  mineKindLabel,
  mineRemainS,
  mineWeaknessSlots,
  raidStakeCost,
  sandShortTip,
  bannerLevelOf,
  bannerUpgradeReady,
  treasureCrewCap,
  treasureHaulRows,
  treasureRaidOpenForReinforce,
  vaultQty,
  type TreasureRefreshPay,
} from '../sim/treasureMine'
import { formatRemainClock, raidMarchCaption, raidPhaseOf } from '../sim/march'
import type { BountyTarget, RuneItemId, TreasureMine, Worker } from '../sim/types'
import CombatPickSheet from './combatPickSheet.vue'
import TreasureBannerPanel from './treasureBannerPanel.vue'
import TreasureMineTips from './treasureMineTips.vue'
import { pushFloatTip } from './floatTips'
import { useGameStore } from './gameStore'

const game = useGameStore()
const bannerOpen = ref(false)
const bountyOpen = ref(false)

function bannerLevel(): number {
  return bannerLevelOf(game.save)
}

function jadeOnHand(): number {
  return vaultQty(game.save, 'jade')
}

function bannerReady(): boolean {
  return bannerUpgradeReady(game.save)
}

function raidCaption(mine: TreasureMine) {
  return raidMarchCaption(mine, raidElapsed())
}
function raidLive(mine: TreasureMine) {
  return raidPhaseOf(mine.raid) === 'fighting'
}
const frameNow = useFrameNow()
const mines = computed(() => game.save.treasureMines.mines)
const digViews = computed(() => {
  const now = frameNow.value
  const views = new Map<string, { pct: number; label: string }>()
  for (const mine of mines.value) {
    const pace = mineDigReadout(game.save, mine)
    if (!pace) continue
    const fill = visualStationProgress({
      progress: pace.fill,
      speed: pace.intervalS > 0 ? 1 / pace.intervalS : 0,
      stalled: false,
      assigned: 1,
      lastTick: game.save.lastTick,
      now,
    })
    views.set(mine.id, { pct: Math.min(100, fill * 100), label: mineDigSpeedLabel(pace.fastestS) })
  }
  return views
})
const haulRows = computed(() => treasureHaulRows(game.save))
const postedBounty = computed(() => game.save.treasureMines.bounty)
const sandOnHand = computed(() => game.save.treasureMines.vault.sandGold ?? 0)
function vaultQtyOf(id: (typeof TREASURE_KINDS)[number]): number {
  return game.save.treasureMines.vault[id] ?? 0
}
function shortSand(cost: number): boolean {
  return sandOnHand.value < cost
}
function stakeOf(mine: TreasureMine): number {
  return raidStakeCost(mine.shadows.length)
}
function showScout(mine: TreasureMine): boolean {
  return mine.raid == null && !mineFullyRevealed(mine)
}
const jewelsOnHand = computed(() => vaultQty(game.save, 'jewel'))
const pickKind = ref<'mine' | 'raid' | 'reinforce' | null>(null)
const pickCandidates = computed(() => allMobilizeCandidates(game.save))
const pickMineId = ref<string | null>(null)
const picked = ref<string[]>([])
const runes = ref<Partial<Record<string, RuneItemId>>>({})
const pickOpen = computed(() => pickMineId.value != null)
const activeMine = computed(() => mines.value.find((row) => row.id === pickMineId.value) ?? null)
const crewCap = computed(() => treasureCrewCap(game.save))
const pickMax = computed(() => {
  if (pickKind.value === 'reinforce') return 1
  if (pickKind.value === 'raid') return TREASURE_RAID_CAP
  if (!activeMine.value) return crewCap.value
  return Math.max(0, crewCap.value - activeMine.value.crewIds.length)
})
const pickSlotOffset = computed(() => {
  if (pickKind.value === 'reinforce') return activeMine.value?.raid?.queue.length ?? 0
  if (pickKind.value === 'mine') return activeMine.value?.crewIds.length ?? 0
  return 0
})
const pickTitle = computed(() => (pickKind.value === 'reinforce' ? '选择增援苦工' : ''))
const pickConfirm = computed(() => (pickKind.value === 'reinforce' ? '增援' : ''))
const slotSheet = ref<SlotSheet | null>(null)

function mineRally(mine: TreasureMine) {
  return mobilizationView(game.save, treasureMobilization(game.save, mine.id))
}

function reserveWidth(mine: TreasureMine): string {
  if (mine.reserveMax <= 0) return '0%'
  const pct = Math.min(100, Math.max(0, (mine.reserve / mine.reserveMax) * 100))
  return `${pct.toFixed(2)}%`
}

function clock(mine: TreasureMine): string {
  const safe = mineRemainS(mine, game.save.elapsedS)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function shortJewel(cost: number): boolean {
  return jewelsOnHand.value < cost
}

function jewelBlock(cost: number): string | null {
  if (!shortJewel(cost)) return null
  return jewelShortTip(cost, jewelsOnHand.value)
}

function showReinforce(mine: TreasureMine): boolean {
  return treasureRaidOpenForReinforce(mine)
}

function showWard(mine: TreasureMine): boolean {
  return mine.owner === 'player' && mine.raid == null
}

function fortifyRemain(mine: TreasureMine): number {
  return fortifyRemainS(mine, raidElapsed())
}

function trapRemain(mine: TreasureMine): number {
  return trapRemainS(mine, raidElapsed())
}

function fortifyBlock(mine: TreasureMine): string | null {
  if (fortifyRemain(mine) > 0) return null
  return jewelBlock(TREASURE_FORTIFY_COST)
}

function trapBlock(mine: TreasureMine): string | null {
  if (trapRemain(mine) > 0) return null
  return jewelBlock(TREASURE_TRAP_COST)
}

function assaultRemain(mine: TreasureMine): number {
  if (mine.raid || typeof mine.assaultWarnAtS !== 'number') return 0
  return Math.max(0, Math.ceil(mine.assaultWarnAtS - raidElapsed()))
}

function assaultWho(mine: TreasureMine): string {
  const names = (mine.assaultParty ?? []).map((shadow) => shadow.name).filter((name) => name)
  if (names.length === 0) return ''
  if (names.length === 1) return names[0] ?? ''
  return `${names[0]} 等 ${names.length} 人`
}

function reinforceBlock(mine: TreasureMine): string | null {
  const jewel = jewelBlock(TREASURE_REINFORCE_COST)
  if (jewel) return jewel
  if (!pickCandidates.value.some((w) => workerMobilizeStatus(game.save, w).pickable)) return '没有可调派苦工'
  if ((mine.raid?.queue.length ?? 0) >= TREASURE_RAID_CAP) return '抢夺最多 3 人'
  return null
}

function openPick(kind: 'mine' | 'raid' | 'reinforce', mineId: string) {
  pickKind.value = kind
  pickMineId.value = mineId
  picked.value = []
  runes.value = {}
}

function closePick() {
  pickKind.value = null
  pickMineId.value = null
  picked.value = []
  runes.value = {}
}

function togglePick(worker: Worker) {
  if (!workerMobilizeStatus(game.save, worker).pickable) return
  game.clearWorkerNew(worker.id)
  const id = worker.id
  if (picked.value.includes(id)) {
    picked.value = picked.value.filter((row) => row !== id)
    const next = { ...runes.value }
    delete next[id]
    runes.value = next
    return
  }
  if (picked.value.length >= pickMax.value) {
    pushFloatTip(`最多选 ${pickMax.value} 人`, 'err')
    return
  }
  picked.value = [...picked.value, id]
}

function raidElapsed(): number {
  const dt = Math.max(0, Math.min(1, (frameNow.value - game.save.lastTick) / 1000))
  return game.save.elapsedS + dt
}

function raidHuds(mine: TreasureMine) {
  const hud = treasureRaidHud(
    mine,
    game.save.workers,
    raidElapsed(),
    game.save.playerName,
    game.save.playerAvatarId,
    crewCap.value,
  )
  return hud ? [hud] : []
}

function ownerLabel(mine: TreasureMine): string {
  if (mine.owner === 'player') return `我方开采 ${mine.crewIds.length}/${crewCap.value}`
  if (mine.owner === 'empty') return '无人矿'
  return '敌人驻守'
}

function onRaidSlot(mine: TreasureMine, side: 'attack' | 'defend', index: number) {
  const press = raidSlotPress(mine, game.save.workers, side, index, game.save)
  if (press.kind === 'tip') {
    pushFloatTip(press.text)
    return
  }
  slotSheet.value = press.sheet
}

function onRaid(mine: TreasureMine) {
  const cost = stakeOf(mine)
  if (shortSand(cost)) {
    pushFloatTip(sandShortTip(cost))
    return
  }
  openPick('raid', mine.id)
}

function onRefresh(pay: TreasureRefreshPay) {
  game.refreshTreasureMines(pay)
}

function onBounty() {
  if (postedBounty.value) {
    pushFloatTip('已有悬赏')
    return
  }
  bountyOpen.value = true
}

function bountyShort(target: BountyTarget): boolean {
  return jewelsOnHand.value < TREASURE_BOUNTY_COST[target]
}

function postBounty(target: BountyTarget) {
  if (bountyShort(target)) {
    pushFloatTip(jewelShortTip(TREASURE_BOUNTY_COST[target], jewelsOnHand.value))
    return
  }
  const result = game.postTreasureBounty(target)
  if (result.ok) bountyOpen.value = false
}

function showDug(mine: TreasureMine): boolean {
  return mine.owner === 'player' && !isLegacyTreasureMine(mine)
}

function bountyMark(mine: TreasureMine): string {
  return mine.bounty ? `目标 ${bountyTargetLabel(mine.bounty)}` : ''
}

function onReinforce(mine: TreasureMine) {
  const blocked = reinforceBlock(mine)
  if (blocked) {
    pushFloatTip(blocked)
    return
  }
  openPick('reinforce', mine.id)
}

function onFortify(mine: TreasureMine) {
  if (fortifyRemain(mine) > 0) return
  const blocked = fortifyBlock(mine)
  if (blocked) {
    pushFloatTip(blocked)
    return
  }
  game.fortifyTreasureMine(mine.id)
}

function onTrap(mine: TreasureMine) {
  if (trapRemain(mine) > 0) return
  const blocked = trapBlock(mine)
  if (blocked) {
    pushFloatTip(blocked)
    return
  }
  game.trapTreasureMine(mine.id)
}

function confirmPick() {
  const mineId = pickMineId.value
  if (!mineId) return
  if (pickKind.value === 'reinforce') {
    const workerId = picked.value[0]
    if (!workerId) return
    const result = game.reinforceTreasureRaid(mineId, workerId)
    if (result.ok) closePick()
    return
  }
  if (pickKind.value === 'raid') {
    const result = game.startTreasureRaid(mineId, [...picked.value], runes.value)
    if (result.ok) closePick()
    return
  }
  const result = game.claimTreasureMine(mineId, [...picked.value])
  if (result.ok) closePick()
}
</script>

<template>
  <section class="mines" aria-label="夺宝矿洞">
    <button type="button" class="banner-bar" aria-label="战旗" @click="bannerOpen = true">
      <span>战旗 Lv{{ bannerLevel() }}</span>
      <span class="banner-jade">荣誉徽记 <b>{{ jadeOnHand() }}</b></span>
      <i v-if="bannerReady()" class="banner-dot" />
    </button>
    <div class="vault-row">
      <ul class="vault" aria-label="宝库">
        <li v-for="id in TREASURE_KINDS" :key="id">
          <span>{{ TREASURE_LABEL[id] }}</span>
          <b>{{ vaultQtyOf(id) }}</b>
        </li>
      </ul>
      <ul class="haul" aria-label="夺宝收获">
        <li v-for="row in haulRows" :key="row.id">
          <span>{{ row.label }}</span>
          <b>{{ row.qty }}</b>
        </li>
      </ul>
      <div class="refresh">
        <ActButton
          icon="refresh"
          kind="minor"
          :cost="`${TREASURE_REFRESH_SAND_COST} 砂金`"
          :class="{ 'is-short': shortSand(TREASURE_REFRESH_SAND_COST) }"
          :title="shortSand(TREASURE_REFRESH_SAND_COST) ? sandShortTip(TREASURE_REFRESH_SAND_COST) : undefined"
          @click="onRefresh('sandGold')"
        >刷新</ActButton>
        <ActButton
          icon="refresh"
          kind="minor"
          :cost="`${TREASURE_REFRESH_COST} 钻`"
          :class="{ 'is-short': game.save.diamonds < TREASURE_REFRESH_COST }"
          :title="game.save.diamonds < TREASURE_REFRESH_COST ? '钻石不足' : undefined"
          @click="onRefresh('diamonds')"
        >刷新</ActButton>
        <button
          type="button"
          :class="{ 'is-posted': postedBounty != null }"
          @click="onBounty"
        >{{ bountyButtonLabel(postedBounty) }}</button>
      </div>
    </div>
    <div class="board">
      <article v-for="mine in mines" :key="mine.id" class="card" :class="{ bounty: mine.bounty != null }">
        <TreasureMineTips :mine-id="mine.id" />
        <header>
          <div class="titles">
            <span class="kind">{{ mineKindLabel(mine) }}</span>
            <span class="tags">
              <i v-if="mine.bounty" class="bounty-mark">悬赏</i>
              <i v-if="mine.bounty">{{ bountyMark(mine) }}</i>
              <i>{{ ownerLabel(mine) }}</i>
            </span>
          </div>
          <ActButton
            v-if="showScout(mine)"
            icon="scout"
            kind="minor"
            :cost="`${TREASURE_SCOUT_COST} 砂金`"
            :class="{ 'is-short': shortSand(TREASURE_SCOUT_COST) }"
            :title="shortSand(TREASURE_SCOUT_COST) ? sandShortTip(TREASURE_SCOUT_COST) : undefined"
            @click="game.scoutTreasureMine(mine.id)"
          >侦察</ActButton>
        </header>
        <p class="weak">
          弱点
          <CombatAttrIcon
            v-for="(slot, index) in mineWeaknessSlots(mine)"
            :key="`${mine.id}-w-${index}`"
            :attr="slot"
          />
        </p>
        <div class="meters">
          <p class="meter reserve">
            <i
              class="dig-bar"
              role="progressbar"
              aria-label="储量"
              :aria-valuenow="mine.reserve"
              :aria-valuemin="0"
              :aria-valuemax="mine.reserveMax"
              :aria-valuetext="`${mine.reserve}/${mine.reserveMax}`"
            ><b :style="{ width: reserveWidth(mine) }" /></i>
            <span>{{ mine.reserve }}/{{ mine.reserveMax }}</span>
          </p>
          <p v-if="digViews.get(mine.id)" class="meter dig">
            <i
              class="dig-bar"
              role="progressbar"
              aria-label="开采进度"
              :aria-valuenow="Math.round(digViews.get(mine.id)!.pct)"
              aria-valuemin="0"
              aria-valuemax="100"
            ><b :style="{ width: digViews.get(mine.id)!.pct.toFixed(2) + '%' }" /></i>
            <span>{{ digViews.get(mine.id)!.label }}</span>
          </p>
        </div>
        <p v-if="showDug(mine)" class="dug">本洞矿石 {{ mine.dugOre }} · 荒晶 {{ mine.dugCrystal }}</p>
        <p class="label">消失倒计时 {{ clock(mine) }}</p>
        <p v-if="assaultRemain(mine) > 0" class="assault-warn">
          即将来袭 {{ assaultWho(mine) }} {{ formatRemainClock(assaultRemain(mine)) }}
        </p>
        <p v-if="fortifyRemain(mine) > 0" class="ward-state">加固中 剩 {{ formatRemainClock(fortifyRemain(mine)) }}</p>
        <p v-if="trapRemain(mine) > 0" class="ward-state">陷阱中 剩 {{ formatRemainClock(trapRemain(mine)) }}</p>
        <template v-for="hud in raidHuds(mine)" :key="`${mine.id}-raid`">
          <div class="bars">
            <p class="bar-line">
              <PlayerAvatar :id="hud.defend.avatarId" />
              <span>{{ hud.defend.name }}</span>
            </p>
            <HpBar variant="enemy" :hp="hud.defend.hp" :hp-max="hud.defend.hpMax" />
            <div class="raid-slots" aria-label="守方槽位">
              <button
                v-for="(mark, index) in hud.defend.slots"
                :key="`${mine.id}-def-slot-${index}`"
                type="button"
                class="raid-slot"
                :class="mark"
                :aria-label="`槽位 ${index + 1} ${raidSlotLabel(mark)}`"
                @click="onRaidSlot(mine, 'defend', index)"
              >{{ index + 1 }}</button>
            </div>
            <ActChargeBar enemy v-if="raidLive(mine)" :fill="hud.defend.fill" />
            <template v-if="hud.attack">
              <p class="bar-line">
                <PlayerAvatar :id="hud.attack.avatarId" />
                <span>{{ hud.attack.name }}</span>
              </p>
              <HpBar :hp="hud.attack.hp" :hp-max="hud.attack.hpMax" />
              <div class="raid-slots" aria-label="攻方槽位">
                <button
                  v-for="(mark, index) in hud.attack.slots"
                  :key="`${mine.id}-atk-slot-${index}`"
                  type="button"
                  class="raid-slot"
                  :class="mark"
                  :aria-label="`槽位 ${index + 1} ${raidSlotLabel(mark)}`"
                  @click="onRaidSlot(mine, 'attack', index)"
                >{{ index + 1 }}</button>
              </div>
              <ActChargeBar v-if="raidLive(mine)" :fill="hud.attack.fill" />
            </template>
          </div>
        </template>
        <p v-if="raidCaption(mine)" class="march-line" :class="raidCaption(mine)!.phase">
          {{ raidCaption(mine)!.label }} {{ formatRemainClock(raidCaption(mine)!.remainS) }}
          <i class="march-bar" aria-hidden="true"><b :style="{ width: `${Math.round(raidCaption(mine)!.progress * 100)}%` }" /></i>
        </p>
        <div v-if="showWard(mine)" class="row ward-row">
          <ActButton
            icon="shield"
            kind="primary"
            tone="produce"
            :cost="fortifyRemain(mine) > 0 ? undefined : `${TREASURE_FORTIFY_COST} 珠宝`"
            :disabled="fortifyRemain(mine) > 0"
            :class="{ 'is-short': fortifyRemain(mine) > 0 || fortifyBlock(mine) != null }"
            :title="fortifyBlock(mine) ?? undefined"
            @click="onFortify(mine)"
          >{{ fortifyRemain(mine) > 0 ? `加固中 剩 ${formatRemainClock(fortifyRemain(mine))}` : '加固' }}</ActButton>
          <ActButton
            icon="trap"
            kind="primary"
            tone="produce"
            :cost="trapRemain(mine) > 0 ? undefined : `${TREASURE_TRAP_COST} 珠宝`"
            :disabled="trapRemain(mine) > 0"
            :class="{ 'is-short': trapRemain(mine) > 0 || trapBlock(mine) != null }"
            :title="trapBlock(mine) ?? undefined"
            @click="onTrap(mine)"
          >{{ trapRemain(mine) > 0 ? `陷阱中 剩 ${formatRemainClock(trapRemain(mine))}` : '陷阱' }}</ActButton>
        </div>
        <div v-if="mineRally(mine)" class="rally-bar">
          <span class="rally-status">{{ mineRally(mine)!.statusText }}</span>
          <div class="rally-acts">
            <button
              v-if="mineRally(mine)!.hasStationWorker"
              type="button"
              class="rally-btn force"
              @click.stop="game.forceMobilize(mineRally(mine)!.id)"
            >强征</button>
            <button
              type="button"
              class="rally-btn cancel"
              @click.stop="game.cancelMobilize(mineRally(mine)!.id)"
            >取消</button>
          </div>
        </div>
        <div class="row">
          <ActButton
            v-if="mine.owner === 'shadow' && !mine.raid"
            icon="raid"
            kind="primary"
            tone="combat"
            :cost="`${stakeOf(mine)} 砂金`"
            :disabled="!!mineRally(mine)"
            :class="{ 'is-short': shortSand(stakeOf(mine)) }"
            :title="shortSand(stakeOf(mine)) ? sandShortTip(stakeOf(mine)) : undefined"
            @click="onRaid(mine)"
          >抢夺</ActButton>
          <ActButton
            v-if="mine.owner === 'empty' && !mine.raid"
            icon="dig"
            kind="primary"
            tone="produce"
            :disabled="!!mineRally(mine)"
            @click="openPick('mine', mine.id)"
          >开采</ActButton>
          <ActButton
            v-if="showReinforce(mine) && !mineRally(mine)"
            icon="reinforce"
            kind="primary"
            tone="combat"
            :cost="`${TREASURE_REINFORCE_COST} 珠宝`"
            :class="{ 'is-short': reinforceBlock(mine) != null }"
            :title="reinforceBlock(mine) ?? undefined"
            @click="onReinforce(mine)"
          >增援</ActButton>
          <ActButton
            v-if="mine.owner === 'player' && !mine.raid"
            icon="leave"
            kind="danger"
            @click="game.abandonTreasureMine(mine.id)"
          >撤出</ActButton>
        </div>
      </article>
    </div>

    <CombatPickSheet
      :open="pickOpen"
      :max="pickMax"
      :candidates="pickCandidates"
      :picked="picked"
      :runes="runes"
      mode="start"
      :title-text="pickTitle"
      :confirm-text="pickConfirm"
      :confirm-icon="pickKind === 'mine' ? 'dig' : pickKind === 'reinforce' ? 'reinforce' : 'raid'"
      :confirm-tone="pickKind === 'mine' ? 'produce' : 'combat'"
      :show-runes="pickKind === 'raid'"
      :show-assist="false"
      :slot-offset="pickSlotOffset"
      talent-scene="treasure"
      @close="closePick"
      @confirm="confirmPick"
      @toggle="togglePick"
      @update:runes="runes = $event"
    />
    <ModeHelpSheet v-if="slotSheet" :title="slotSheet.title" :rows="slotSheet.rows" @close="slotSheet = null" />
    <TreasureBannerPanel v-if="bannerOpen" @close="bannerOpen = false" />
    <div v-if="bountyOpen" class="mask" @click.self="bountyOpen = false">
      <section class="bounty-sheet" role="dialog" aria-modal="true" aria-label="珠宝悬赏">
        <header>
          <h2>悬赏</h2>
          <button type="button" @click="bountyOpen = false">关闭</button>
        </header>
        <p class="bounty-have">珠宝 <b>{{ jewelsOnHand }}</b></p>
        <p class="bounty-note">下一座新洞必定是宝藏洞，每份出 2 个目标。</p>
        <ul>
          <li v-for="target in BOUNTY_TARGETS" :key="target">
            <button
              type="button"
              :disabled="bountyShort(target)"
              :class="{ 'is-short': bountyShort(target) }"
              :title="bountyShort(target) ? jewelShortTip(TREASURE_BOUNTY_COST[target], jewelsOnHand) : undefined"
              @click="postBounty(target)"
            >{{ bountyTargetLabel(target) }} {{ TREASURE_BOUNTY_COST[target] }} 珠宝</button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<style scoped>
.mines {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.banner-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  margin: 0;
  padding: 6px 18px 6px 14px;
  border: var(--border) solid var(--stroke);
  border-radius: var(--radius-card);
  background:
    var(--paper-grain),
    linear-gradient(90deg, #7c2418 0%, #9a3820 50%, #6c1e14 100%);
  background-blend-mode: multiply, normal;
  color: #fff6e2;
  text-shadow: 0 1px 2px #260a06;
  box-shadow:
    0 3px 0 var(--stroke-deep),
    inset 0 1.5px 0 rgba(255, 222, 168, 0.45);
  font-size: 14px;
  font-weight: 800;
}

.banner-jade b {
  font-family: var(--font-mono);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: #ffd86b;
}

.banner-dot {
  position: absolute;
  top: 4px;
  right: 8px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--danger);
  box-shadow: 0 0 0 2px #fff8df;
}

.vault {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.vault li {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin: 0;
  padding: 3px 9px;
  border: 2px solid var(--gold-deep);
  border-radius: 999px;
  background: linear-gradient(180deg, #fffaf0 0%, var(--slot) 100%);
  box-shadow: 0 1.5px 0 rgba(42, 22, 8, 0.25), inset 0 1px 0 #fff;
  font-size: 12px;
  font-weight: 700;
}

.vault b {
  font-family: var(--font-mono);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: var(--copper);
}

.vault-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.refresh {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.refresh button,
.row button.is-short {
  margin: 0;
}

.refresh button {
  padding: 4px 8px;
  font-size: 12px;
}

.row button.is-short,
.refresh button.is-short {
  cursor: default;
  color: var(--muted);
  background: var(--btn-on);
  box-shadow: none;
  opacity: 0.62;
  filter: grayscale(0.2);
}

.board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.haul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.haul li {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin: 0;
  padding: 2px 8px;
  border: 1.5px solid rgba(112, 70, 28, 0.55);
  border-radius: 999px;
  background: rgba(255, 250, 238, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.haul b {
  font-family: var(--font-mono);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px;
  overflow: visible;
  background-image: var(--parchment-face);
}

.card.bounty {
  border: 2.5px solid #c8962e;
  box-shadow: inset 0 0 0 1.5px #f6e2a2, 0 3px 0 #8a6420;
}

.bounty-mark {
  border-color: #c8962e !important;
  background: #f6e2a2 !important;
}

.dug {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-soft, #6b4e2e);
}

.mask {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(8, 28, 14, 0.58);
}

.bounty-sheet {
  width: min(360px, 100%);
  padding: 14px;
  border: 2px solid var(--gold-deep);
  border-radius: var(--radius-card);
  background: var(--paper, #fffaf0);
}

.bounty-sheet header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.bounty-sheet h2 {
  margin: 0;
  font-size: 16px;
}

.bounty-have,
.bounty-note {
  margin: 8px 0;
  font-size: 13px;
}

.bounty-sheet ul {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.bounty-sheet button.is-short:disabled {
  cursor: default;
  color: var(--muted);
  opacity: 0.62;
}

.card header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.card header :deep(.act.minor) {
  margin-left: auto;
}

.titles {
  display: flex;
  flex: 1 1 100%;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.kind {
  font-family: var(--font-display);
  font-size: 15px;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.meters {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.meter {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
}

.reserve span {
  flex: 0 0 auto;
  font-family: var(--font-mono);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--copper);
}

.dig-bar {
  flex: 1 1 auto;
  height: 8px;
  border-radius: 99px;
  border: 1px solid rgba(72, 42, 16, 0.45);
  background: rgba(58, 34, 12, 0.28);
  overflow: hidden;
}

.dig-bar b {
  display: block;
  height: 100%;
  background: var(--bar-fill-green);
}

.dig span {
  flex: 0 0 auto;
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-soft, #6b4e2e);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  margin-left: auto;
}

.tags i {
  font-style: normal;
  padding: 1px 7px;
  border: 1.5px solid var(--gold-deep);
  border-radius: 999px;
  background: var(--slot);
  color: var(--ink);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
}

.weak {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 13px;
}

.label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--copper);
  line-height: 1.5;
}

.assault-warn {
  margin: 0;
  padding: 4px 8px;
  border-radius: 8px;
  background: #fde8e4;
  color: var(--danger);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.ward-state {
  margin: 0;
  color: var(--copper);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ward-row {
  flex-wrap: nowrap;
  width: 100%;
  min-width: 0;
}

.ward-row :deep(button.act.primary) {
  flex: 1 1 0;
  width: auto;
  min-width: 0;
  min-height: 40px;
  padding: 4px 6px;
  gap: 4px;
  font-size: 12px;
}

.ward-row :deep(button.act .lab) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.march-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  width: 100%;
  margin: 4px 0;
  font-size: 12px;
  font-weight: 800;
}

.march-line .march-bar {
  flex: 1 1 100%;
  height: 4px;
  overflow: hidden;
  border-radius: 99px;
  background: rgba(90, 48, 16, 0.16);
}

.march-line .march-bar b {
  display: block;
  height: 100%;
}

.march-line.marchOut,
.march-line.marchHomeWin {
  color: #8a4e12;
}

.march-line.marchOut .march-bar b,
.march-line.marchHomeWin .march-bar b {
  background: var(--bar-fill-green);
}

.march-line.marchHomeLose {
  color: #243656;
}

.march-line.marchHomeLose .march-bar b {
  background: linear-gradient(90deg, #6d8fd4, #243656);
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.card .row button:not(.act) {
  font-size: 14px;
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bar-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 13px;
}

.raid-slots {
  display: flex;
  gap: 4px;
  align-items: center;
}

.raid-slot {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 18px;
  height: 18px;
  min-width: 18px;
  min-height: 18px;
  padding: 0;
  border-radius: 3px;
  box-shadow: none;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0;
}

.raid-slot:active:not(:disabled) {
  transform: none;
}

.raid-slot.filled {
  border: 2px solid var(--gold-deep);
  background: var(--gold);
  color: var(--ink);
}

.raid-slot.empty {
  border: 1px dashed var(--muted);
  background: transparent;
  color: var(--muted);
}

.raid-slot.dead {
  border: 2px solid #8a3228;
  background: #8a3228;
  color: #fff8ee;
  text-decoration: line-through;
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
</style>
