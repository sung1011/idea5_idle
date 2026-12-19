import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { assignRestingToFirstEmpty, assignWorker } from '../sim/assign'
import {
  clearManualQueue,
  dispatchManualRound,
  pullWaitingManualRounds,
  toggleStationAuto,
} from '../sim/workshopDispatch'
import { selectStationFocus } from '../sim/stationFocus'
import { claimDailyCommission, refreshDailyCommissions } from '../sim/dailyCommissions'
import { claimAllPveLoot, triggerCombatWarcry, useCombatEmergencyPotion } from '../sim/combatAid'
import { equipWorkerEmblem, forgeEmblem, unequipWorkerEmblem, type EmblemId } from '../sim/emblems'
import { exchangeSupplyPack, type SupplyPackOfferId } from '../sim/supplyPack'
import { challengeTrialFloor, sweepTrialTower } from '../sim/trialTower' 
import { claimBeastDailyMilestone, claimHerbDailyMilestone } from '../sim/pvpDailyMilestones'
import {
  cancelMobilizeOrder,
  forceMobilizeOrder,
  launchReadyBeastMobilization,
  submitMobilization,
  takeMobilizeNotices,
} from '../sim/mobilize'
import { beastMobilization } from '../sim/mobilizeQuery'
import { cloneSave } from '../sim/clone'
import { applyPlayerProfile, createSave } from '../sim/createSave'
import {
  gmAddDiamonds,
  gmAddGold,
  gmAddMaxQualityWorker,
  gmAddTechPoints,
  gmAddWorkers,
  gmCompleteAllTasks,
  gmFillBankBasics,
  gmFillHerbStamina,
  gmMaxStations,
  gmResetSave,
  gmSkipGuide,
  gmSummonTravelingMerchant,
} from '../sim/gm'
import { hasUnread, listedMessages, markAllRead } from '../sim/messages'
import {
  beastCower,
  beastDodge,
  beastInterrupt,
  discardBeastFx,
  finishBeastFightAuto,
  gmBeastCycleKind,
  gmBeastFillStamina,
  gmBeastJumpToLine,
  setBeastAuto,
  startBeastFight,
  takeBeastNotices,
} from '../sim/beastPvp'
import {
  breakthroughStation,
  craftBeastFeast,
  craftBeastOil,
  craftBoneSoup,
  craftHunterSkewer,
} from '../sim/beastCraft'
import { startHerbWeed, takeHerbPvpNotices, useHerbProbe } from '../sim/herbPvp'
import { takeKnightXpFloats } from '../sim/knightLevel'
import { settleOffline } from '../sim/offline'
import { showKnightXpPop } from './knightXpToast'
import { clearPotionSlot, installPotionSlot } from '../sim/potionSlots'
import { potionSlotItem, usePotionSlot } from '../sim/potions'
import { selectRestFood, takeRestEatNotices } from '../sim/food'
import { batchFuseRestWorkers } from '../sim/fuse'
import { recruitWorker, clearWorkerNew } from '../sim/recruit'
import { selectStationCategory } from '../sim/stationProgress'
import type { RunePickMap } from '../sim/runes'
import {
  barterMerchant,
  buyMerchant,
  claimLoot,
  exploreBoard,
  reinforceCombat,
  reinforceLostCombat,
  startCombat,
  pawnMerchant,
  sellBulk,
  submitArtisan,
} from '../sim/encounters'
import { claimDungeonChest, reinforceDungeonCombat, startDungeonCombat } from '../sim/dungeon'
import {
  abandonTreasureMine,
  claimTreasureMine,
  fortifyTreasureMine,
  trapTreasureMine,
  postTreasureBounty,
  refreshTreasureMineBoard,
  reinforceTreasureRaid,
  scoutTreasureMine,
  startTreasureRaid,
  takeTreasureVaultNotices,
  upgradeTreasureBanner,
  type TreasureRefreshPay,
} from '../sim/treasureMine'
import { claimGuideQuest, ensureGuidePotionCampTarget, guideClaimNotice, markGuideQuestRuneOpened } from '../sim/guideQuest'
import {
  buyMarketGoldSupply,
  buyTravelingMerchantGoldGood,
  deliverTravelingMerchant,
  markTravelingMerchantSeen,
  type MarketGoldSupplyId,
} from '../sim/travelingMerchant'
import {
  claimMonsterProgress,
  equipMonsterCosmetic,
  exchangeMonsterShard,
  type MonsterCosmeticId,
  type MonsterProgressId,
} from '../sim/monsterCodex'
import { claimRaceProgress, type RaceProgressId } from '../sim/raceCodex'
import { mainlineTaskAt, syncGuideQuestMet } from '../sim/mainlineQuest'
import { markModuleSeen, moduleNoticeOn, type ModuleId } from '../sim/moduleUnlock'
import { researchNextTech, researchTech, resetAllTech } from '../sim/tech'
import { tapWorkshopStation } from '../sim/stations'
import { PLAYABLE_STATION_IDS, type FoodItemId } from '../sim/tables'
import { tick } from '../sim/tick'
import { takeWorkshopHpEfficiencyTip } from '../sim/workshopHp'
import type {
  ActionResult,
  BountyTarget,
  CategoryId,
  ItemId,
  MerchantGoldGoodId,
  PotionItemId,
  Save,
  StationId,
  Worker,
} from '../sim/types'
import { pushCombatLogTip } from './encounterTips'
import { pushFloatTip } from './floatTips'
import { announceFuseJackpot } from './fuseJackpotFlash'
import { announceWorkerEats } from './workerEatFlash'
import { announceWorkerLevelUps, workerLevelSnapshot } from './workerLevelFlash'
import { clearSave, loadSave, persistSave } from './saveGame'
import { pushCycleGain } from './stationTips'
import { noteTreasureDrop } from './treasureMineTips'
import { offerActionBanter, offerWorkshopBanter } from './workshopBanter'
import { applyWorkerDrag, type WorkerDragSource, type WorkerDropTarget } from './workerDrag'

export const useGameStore = defineStore('game', () => {
  // 整份 Save 替换，不用深层响应式。cloneSave 碰到 Proxy 会剥掉后再 structuredClone。
  const save = shallowRef<Save>(createSave())
  const unread = computed(() => hasUnread(save.value))
  const inbox = computed(() => listedMessages(save.value))
  let timer = 0
  let booted = false
  let combatPickHoldCount = 0
  let beastPanelActive = false

  function persist() {
    persistSave(save.value)
  }

  function notifyWorkshopHpEfficiency(next: Save) {
    const tip = takeWorkshopHpEfficiencyTip(next)
    if (tip) pushFloatTip(tip)
  }

  function flushRestEats(show: boolean) {
    const notices = takeRestEatNotices()
    if (show) announceWorkerEats(notices)
  }

  function flushMobilizeNotices() {
    for (const notice of takeMobilizeNotices()) pushFloatTip(notice.text, notice.kind)
  }

  function liveTick() {
    const levels = workerLevelSnapshot(save.value.workers)
    const produced: StationId[] = []
    save.value = tick(save.value, {
      holdCampDispatch: combatPickHoldCount > 0,
      beastPanelActive,
      onGain: (gain) => {
        pushCycleGain(gain)
        if (gain.lots.length > 0) produced.push(gain.stationId)
      },
      onCombatLog: (encounterId, text, kind) => {
        pushCombatLogTip(encounterId, text, kind)
      },
      onTreasureDrop: (drop) => {
        noteTreasureDrop(drop)
      },
    })
    announceWorkerLevelUps(levels, save.value.workers)
    flushRestEats(true)
    flushVaultNotices()
    flushHerbNotices()
    flushBeastNotices()
    flushMobilizeNotices()
    offerWorkshopBanter(save.value, produced)
    notifyWorkshopHpEfficiency(save.value)
    flushKnightXp()
    persist()
  }

  function flushVaultNotices() {
    for (const notice of takeTreasureVaultNotices()) pushFloatTip(notice.text, notice.kind)
  }

  function flushBeastNotices() {
    for (const notice of takeBeastNotices()) pushFloatTip(notice.text, notice.kind)
  }

  function flushHerbNotices() {
    for (const notice of takeHerbPvpNotices()) pushFloatTip(notice.text, notice.kind)
  }

  function flushKnightXp() {
    const gained = takeKnightXpFloats().reduce((sum, amount) => sum + amount, 0)
    if (gained > 0) showKnightXpPop(gained)
  }

  function assignmentSnapshot(): Map<string, StationId | null> {
    return new Map(save.value.workers.map((worker) => [worker.id, worker.assignment]))
  }

  function isPlayableStation(stationId: StationId | null | undefined): stationId is StationId {
    return !!stationId && (PLAYABLE_STATION_IDS as readonly string[]).includes(stationId)
  }

  function offerFreshAssign(before: Map<string, StationId | null>) {
    for (const worker of save.value.workers) {
      if (!before.has(worker.id)) continue
      if (before.get(worker.id) != null) continue
      if (!isPlayableStation(worker.assignment)) continue
      offerActionBanter(save.value, 'assign', { workerId: worker.id, stationId: worker.assignment })
      return
    }
  }

  function offerFused(beforeIds: ReadonlySet<string>) {
    const created = save.value.workers.find(
      (worker) => !beforeIds.has(worker.id) && isPlayableStation(worker.assignment),
    )
    if (!created?.assignment) return
    offerActionBanter(save.value, 'fuse', { workerId: created.id, stationId: created.assignment })
  }

  function apply(fn: (s: Save) => ActionResult): ActionResult {
    const beforeIds = new Set(save.value.workers.map((worker) => worker.id))
    const next = cloneSave(save.value)
    const levels = workerLevelSnapshot(save.value.workers)
    const result = fn(next)
    if (result.ok) {
      syncGuideQuestMet(next)
      save.value = next
      notifyWorkshopHpEfficiency(next)
      flushKnightXp()
      persist()
      if (result.message) pushFloatTip(result.message, 'ok')
      if (result.fuseJackpot) {
        const created = next.workers.find((worker) => !beforeIds.has(worker.id))
        if (created) announceFuseJackpot(created.id)
      }
      announceWorkerLevelUps(levels, next.workers)
      flushRestEats(true)
    } else {
      takeKnightXpFloats()
      flushRestEats(false)
      pushFloatTip(result.reason, 'err')
    }
    return result
  }

  function applyCatchUp(from: Save) {
    const result = settleOffline(from)
    save.value = result.save
    notifyWorkshopHpEfficiency(save.value)
    flushRestEats(false)
    flushVaultNotices()
    flushKnightXp()
    persist()
    return result
  }

  function catchUp() {
    applyCatchUp(save.value)
  }

  function onVis() {
    if (document.visibilityState === 'hidden') {
      if (timer) {
        window.clearInterval(timer)
        timer = 0
      }
      if (save.value.beastPvp?.fight) {
        finishBeastFightAuto(save.value, true)
        discardBeastFx()
        save.value = cloneSave(save.value)
      }
      persist()
      return
    }
    catchUp()
    if (!timer) {
      timer = window.setInterval(liveTick, 1000)
    }
  }

  function boot() {
    if (booted) return
    booted = true
    const loaded = loadSave()
    if (loaded) applyCatchUp(loaded)
    else persist()
  }

  boot()

  function startClock() {
    stopClock()
    boot()
    timer = window.setInterval(liveTick, 1000)
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', persist)
    window.addEventListener('beforeunload', persist)
  }

  function stopClock() {
    if (timer) {
      window.clearInterval(timer)
      timer = 0
    }
    document.removeEventListener('visibilitychange', onVis)
    window.removeEventListener('pagehide', persist)
    window.removeEventListener('beforeunload', persist)
  }

  return {
    save,
    unread,
    inbox,
    startClock,
    stopClock,
    recruit: () => apply(recruitWorker),
    clearWorkerNew: (workerId: string) => {
      const worker = save.value.workers.find((w) => w.id === workerId)
      if (!worker?.isNew) return
      apply((s) => {
        clearWorkerNew(s, workerId)
        return { ok: true }
      })
    },
    dispatchManualRound: (stationId: StationId) => apply((s) => dispatchManualRound(s, stationId)),
    tapStation: (stationId: StationId) =>
      apply((s) =>
        tapWorkshopStation(s, stationId, Date.now(), (gain) => {
          pushCycleGain(gain)
        }),
      ),
    clearManualQueue: (stationId: StationId) => apply((s) => clearManualQueue(s, stationId)),
    toggleStationAuto: (stationId: StationId) => apply((s) => toggleStationAuto(s, stationId)),
    assign: (workerId: string, stationId: StationId | null) => {
      const before = assignmentSnapshot()
      const result = apply((s) => assignWorker(s, workerId, stationId))
      if (result.ok) offerFreshAssign(before)
      return result
    },
    dragAssign: (source: WorkerDragSource, target: WorkerDropTarget) => {
      const before = assignmentSnapshot()
      const beforeIds = new Set(before.keys())
      const result = apply((s) => applyWorkerDrag(s, source, target))
      if (!result.ok) return result
      const created = save.value.workers.some(
        (worker) => !beforeIds.has(worker.id) && isPlayableStation(worker.assignment),
      )
      if (created) offerFused(beforeIds)
      else offerFreshAssign(before)
      return result
    },
    batchFuse: () => apply((s) => batchFuseRestWorkers(s)),
    selectRestFood: (itemId: FoodItemId | null) => apply((s) => selectRestFood(s, itemId)),
    installPotionSlot: (index: number, itemId: ItemId) => apply((s) => installPotionSlot(s, index, itemId)),
    installPotion: (index: number, itemId: PotionItemId) => apply((s) => installPotionSlot(s, index, itemId)),
    clearPotionSlot: (index: number) => apply((s) => clearPotionSlot(s, index)),
    unequipPotion: (index: number) => apply((s) => clearPotionSlot(s, index)),
    usePotionSlot: (index: number) => {
      const itemId = potionSlotItem(save.value, index)
      const result = apply((s) => {
        ensureGuidePotionCampTarget(s)
        return usePotionSlot(s, index)
      })
      if (!result.ok || !itemId) return result
      offerActionBanter(save.value, 'potion', { stationId: null })
      return result
    },
    selectCategory: (stationId: StationId, categoryId: CategoryId) =>
      apply((s) => selectStationCategory(s, stationId, categoryId)),
    selectFocus: (stationId: StationId, itemId: ItemId | null) => {
      const res = apply((s) => selectStationFocus(s, stationId, itemId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    claimCommission: (slotId: string) => {
      const res = apply((s) => claimDailyCommission(s, slotId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    refreshCommissions: () => {
      const res = apply((s) => refreshDailyCommissions(s))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    explore: () => apply(exploreBoard),
    claimGuideQuest: () => {
      const taskId = mainlineTaskAt(save.value.guideQuestStep)?.id ?? ''
      const result = apply(claimGuideQuest)
      if (result.ok) {
        const notice = guideClaimNotice(taskId)
        if (notice) pushFloatTip(notice, 'ok')
      }
      return result
    },
    markModuleSeen: (id: ModuleId) => {
      if (!moduleNoticeOn(save.value, id)) return { ok: true }
      return apply((current) => {
        markModuleSeen(current, id)
        return { ok: true }
      })
    },
    markGuideRuneOpened: () => {
      if (save.value.guideQuestRuneOpened) return
      apply((s) => {
        markGuideQuestRuneOpened(s)
        return { ok: true }
      })
    },
    beginCombatPickHold: () => {
      combatPickHoldCount += 1
    },
    endCombatPickHold: () => {
      combatPickHoldCount = Math.max(0, combatPickHoldCount - 1)
      if (combatPickHoldCount === 0) {
        const next = cloneSave(save.value)
        pullWaitingManualRounds(next)
        assignRestingToFirstEmpty(next)
        save.value = next
        flushRestEats(true)
        persist()
      }
    },
    setBeastPanelActive: (active: boolean) => {
      beastPanelActive = active
      if (active && beastMobilization(save.value)?.readyHold) {
        apply((s) => launchReadyBeastMobilization(s, Date.now()))
      }
    },
    forceMobilize: (orderId: string) =>
      apply((s) => forceMobilizeOrder(s, orderId, Date.now(), pushCombatLogTip)),
    cancelMobilize: (orderId: string) => apply((s) => cancelMobilizeOrder(s, orderId)),
    launchBeastMobilization: () => apply((s) => launchReadyBeastMobilization(s, Date.now())),
    startCombat: (index: number, workerIds: string[], guests?: Worker[], runePicks?: RunePickMap) =>
      apply((s) => {
        const enc = s.encounters[index]
        if (!enc || enc.kind !== 'enemy') {
          return startCombat(s, index, workerIds, Date.now(), pushCombatLogTip, guests, runePicks)
        }
        return submitMobilization(s, {
          target: { scene: 'bounty', encounterId: enc.id, mode: 'start' },
          workerIds,
          guests,
          runePicks,
          now: Date.now(),
          onCombatLog: pushCombatLogTip,
        })
      }),
    reinforceCombat: (index: number, workerIds: string[], guests?: Worker[], runePicks?: RunePickMap) =>
      apply((s) => {
        const enc = s.encounters[index]
        if (!enc || enc.kind !== 'enemy') {
          return reinforceCombat(s, index, workerIds, Date.now(), pushCombatLogTip, guests, runePicks)
        }
        return submitMobilization(s, {
          target: { scene: 'bounty', encounterId: enc.id, mode: 'reinforce' },
          workerIds,
          guests,
          runePicks,
          now: Date.now(),
          onCombatLog: pushCombatLogTip,
        })
      }),
    reinforceLostCombat: (index: number, workerIds: string[], guests?: Worker[], runePicks?: RunePickMap) =>
      apply((s) => {
        const enc = s.encounters[index]
        if (!enc || enc.kind !== 'enemy') {
          return reinforceLostCombat(s, index, workerIds, Date.now(), pushCombatLogTip, guests, runePicks)
        }
        return submitMobilization(s, {
          target: { scene: 'bounty', encounterId: enc.id, mode: 'loseReinforce' },
          workerIds,
          guests,
          runePicks,
          now: Date.now(),
          onCombatLog: pushCombatLogTip,
        })
      }),
    startDungeonCombat: (encounterId: string, workerIds: string[], guests?: Worker[], runePicks?: RunePickMap) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'dungeon', encounterId, mode: 'start' },
          workerIds,
          guests,
          runePicks,
          now: Date.now(),
          onCombatLog: pushCombatLogTip,
        }),
      ),
    reinforceDungeonCombat: (encounterId: string, workerIds: string[], guests?: Worker[], runePicks?: RunePickMap) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'dungeon', encounterId, mode: 'reinforce' },
          workerIds,
          guests,
          runePicks,
          now: Date.now(),
          onCombatLog: pushCombatLogTip,
        }),
      ),
    claimDungeonChest: (encounterId: string) => apply((s) => claimDungeonChest(s, encounterId)),
    startTreasureRaid: (mineId: string, workerIds: string[], runePicks?: RunePickMap) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'treasure', mineId, kind: 'raid' },
          workerIds,
          runePicks,
          now: Date.now(),
        }),
      ),
    scoutTreasureMine: (mineId: string) => apply((s) => scoutTreasureMine(s, mineId)),
    reinforceTreasureRaid: (mineId: string, workerId: string) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'treasure', mineId, kind: 'reinforce' },
          workerIds: workerId ? [workerId] : [],
          now: Date.now(),
        }),
      ),
    upgradeTreasureBanner: () => apply((s) => upgradeTreasureBanner(s)),
    claimTreasureMine: (mineId: string, workerIds: string[]) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'treasure', mineId, kind: 'mine' },
          workerIds,
          now: Date.now(),
        }),
      ),
    abandonTreasureMine: (mineId: string) => apply((s) => abandonTreasureMine(s, mineId)),
    fortifyTreasureMine: (mineId: string) => apply((s) => fortifyTreasureMine(s, mineId)),
    trapTreasureMine: (mineId: string) => apply((s) => trapTreasureMine(s, mineId)),
    refreshTreasureMines: (pay: TreasureRefreshPay = 'diamonds') =>
      apply((s) => refreshTreasureMineBoard(s, pay)),
    postTreasureBounty: (target: BountyTarget) => apply((s) => postTreasureBounty(s, target)),
    startHerbWeed: (plotIndex: number, workerId: string) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'herb', plotIndex },
          workerIds: workerId ? [workerId] : [],
          now: Date.now(),
        }),
      ),
    startBeastFight: (workerIds: string[]) =>
      apply((s) =>
        submitMobilization(s, {
          target: { scene: 'beast' },
          workerIds,
          now: Date.now(),
        }),
      ),
    beastDodge: () => apply(beastDodge),
    beastInterrupt: () => apply(beastInterrupt),
    beastCower: () => apply(beastCower),
    setBeastAuto: (on: boolean) => apply((s) => setBeastAuto(s, on)),
    settleBeastLeave: () => {
      if (!save.value.beastPvp?.fight) return
      finishBeastFightAuto(save.value, true)
      discardBeastFx()
      takeBeastNotices()
      save.value = cloneSave(save.value)
      persist()
    },
    craftBoneSoup: () => apply(craftBoneSoup),
    craftHunterSkewer: () => apply(craftHunterSkewer),
    craftBeastOil: () => apply(craftBeastOil),
    craftBeastFeast: () => apply((s) => craftBeastFeast(s)),
    breakthroughStation: (stationId: StationId) => apply((s) => breakthroughStation(s, stationId)),
    gmBeastFillStamina: () => apply(gmBeastFillStamina),
    gmBeastJumpToLine: () => apply(gmBeastJumpToLine),
    gmBeastCycleKind: () => apply(gmBeastCycleKind),
    useHerbProbe: (plotIndex: number) => apply((s) => useHerbProbe(s, plotIndex)),
    setPlayerProfile: (name: string, avatarId: string) => apply((s) => applyPlayerProfile(s, name, avatarId)),
    claimLoot: (index: number) => apply((s) => claimLoot(s, index)),
    claimAllPve: () => {
      const res = apply(claimAllPveLoot)
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    tossCombatPotion: (encounterId: string) => {
      const res = apply((s) => useCombatEmergencyPotion(s, encounterId, Date.now()))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    triggerWarcry: (encounterId: string) => {
      const res = apply((s) => triggerCombatWarcry(s, encounterId, Date.now()))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    forgeEmblem: () => {
      const res = apply(forgeEmblem)
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    equipEmblem: (workerId: string, emblemId: EmblemId) => {
      const res = apply((s) => equipWorkerEmblem(s, workerId, emblemId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    unequipEmblem: (workerId: string, emblemId: EmblemId) => {
      const res = apply((s) => unequipWorkerEmblem(s, workerId, emblemId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    exchangeSupplyPack: (offerId: SupplyPackOfferId) => {
      const res = apply((s) => exchangeSupplyPack(s, offerId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    toggleFuseBloodlineLock: () =>
      apply((s) => {
        s.fuseLockBloodline = !s.fuseLockBloodline
        return { ok: true }
      }),
    challengeTrialTower: (workerIds: readonly string[]) => {
      let won = false
      const res = apply((s) => {
        const out = challengeTrialFloor(s, workerIds, Date.now())
        won = !!out.won
        return out
      })
      if (res.ok && res.message) pushFloatTip(res.message, won ? 'ok' : 'err')
      return res
    },
    sweepTrialTower: () => {
      const res = apply((s) => sweepTrialTower(s, Date.now()))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    barter: (index: number) => apply((s) => barterMerchant(s, index)),
    buyMerchant: (index: number) => apply((s) => buyMerchant(s, index)),
    pawn: (index: number) => apply((s) => pawnMerchant(s, index)),
    submitArtisan: (index: number) => apply((s) => submitArtisan(s, index)),
    sellBulk: (index: number) => apply((s) => sellBulk(s, index)),
    claimMonsterProgress: (id: MonsterProgressId) => apply((s) => claimMonsterProgress(s, id)),
    claimRaceProgress: (id: RaceProgressId) => apply((s) => claimRaceProgress(s, id)),
    exchangeMonsterShard: (id: MonsterCosmeticId) => apply((s) => exchangeMonsterShard(s, id)),
    equipMonsterCosmetic: (id: MonsterCosmeticId | null) => apply((s) => equipMonsterCosmetic(s, id)),
    gmReset: () => {
      clearSave()
      save.value = gmResetSave()
      persist()
      pushFloatTip('已初始化', 'ok')
    },
    gmAddGold: () => apply(gmAddGold),
    gmAddDiamonds: () => apply(gmAddDiamonds),
    gmAddWorkers: () => apply(gmAddWorkers),
    gmAddMaxQualityWorker: () => apply(gmAddMaxQualityWorker),
    gmMaxStations: () => apply(gmMaxStations),
    gmFillBankBasics: () => apply(gmFillBankBasics),
    gmFillHerbStamina: () => apply(gmFillHerbStamina),
    gmAddTechPoints: () => apply(gmAddTechPoints),
    gmResetTech: () => apply(resetAllTech),
    gmSkipGuide: () => apply(gmSkipGuide),
    gmCompleteAllTasks: () => apply(gmCompleteAllTasks),
    gmSummonTravelingMerchant: () => apply(gmSummonTravelingMerchant),
    deliverTravelingMerchant: () => apply(deliverTravelingMerchant),
    markTravelingMerchantSeen: () => apply(markTravelingMerchantSeen),
    buyMerchantGoldGood: (goodId: MerchantGoldGoodId) => {
      const res = apply((s) => buyTravelingMerchantGoldGood(s, goodId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    buyMarketSupply: (supplyId: MarketGoldSupplyId) => {
      const res = apply((s) => buyMarketGoldSupply(s, supplyId))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    claimHerbMilestone: (tier: 1 | 2 | 3) => {
      const res = apply((s) => claimHerbDailyMilestone(s, tier))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    claimBeastMilestone: (tier: 1 | 2 | 3) => {
      const res = apply((s) => claimBeastDailyMilestone(s, tier))
      if (res.ok && res.message) pushFloatTip(res.message, 'ok')
      return res
    },
    markAllRead: () => apply(markAllRead),
    researchNextTech: () => apply(researchNextTech),
    researchTech: (techId: string) => apply((s) => researchTech(s, techId)),
  }
})
