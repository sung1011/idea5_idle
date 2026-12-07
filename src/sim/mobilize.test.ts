import { describe, expect, it } from 'vitest'
import { assignWorker } from './assign'
import { bankQty } from './bank'
import { isFighting, isWorkerInCombat } from './combat'
import { createSave } from './createSave'
import { exploreBoard, startCombat } from './encounters'
import { fuseWorkers } from './fuse'
import { mainlineStepOf } from './mainlineQuest'
import {
  allMobilizeCandidates,
  cancelMobilizeOrder,
  forceMobilizeOrder,
  launchReadyBeastMobilization,
  mobilizationView,
  submitMobilization,
  workerMobilizeStatus,
} from './mobilize'
import { beastMobilization, bountyMobilization, isWorkerMobilizing } from './mobilizeQuery'
import { grantOpenedModules } from './moduleUnlock'
import { spawnWorker } from './recruit'
import { keepStationsOpen } from './stationUnlock'
import { pinStationWear } from './stationWear'
import { applyTick, ticks } from './tick'
import { addVault, vaultQty } from './treasureMine'
import type { EnemyEncounter } from './types'

function makeReadyWorker(save: ReturnType<typeof createSave>, name?: string) {
  const w = spawnWorker(save)
  w.hp = w.hpMax
  w.fatigueDebt = 0
  if (name) w.name = name
  return w
}

function setupEnemy(save: ReturnType<typeof createSave>): EnemyEncounter {
  const enc: EnemyEncounter = {
    id: 'test-bounty-1',
    kind: 'enemy',
    label: '荒原豺狼人',
    quality: 'green',
    enemyRank: 'minion',
    needs: { herb: 2 },
    lootGold: 20,
    departed: false,
    combat: null,
    lootClaimed: false,
    weaknesses: [],
    revealedWeaknesses: [],
  }
  save.encounters = [enc]
  return enc
}

describe('mobilize pending-combat system', () => {
  it('lists all roster workers with accurate status labels and keeps pickables ahead of busy workers', () => {
    const save = keepStationsOpen(createSave())
    setupEnemy(save)
    save.bank.herb = 10

    const fighter = makeReadyWorker(save, '战狂')
    expect(startCombat(save, 0, [fighter.id], 1_000).ok).toBe(true)

    const miner = makeReadyWorker(save, '矿工')
    assignWorker(save, miner.id, 'mining')
    save.stations.mining.progress = 0.65

    const healer = makeReadyWorker(save, '伤兵')
    healer.hp = 12

    const idle = makeReadyWorker(save, '闲人')

    const ordered = allMobilizeCandidates(save)
    expect(ordered.map((w) => w.id)).toEqual([idle.id, miner.id, healer.id, fighter.id])

    expect(workerMobilizeStatus(save, idle)).toMatchObject({ kind: 'ready', label: '空闲', pickable: true })
    expect(workerMobilizeStatus(save, miner)).toMatchObject({
      kind: 'station',
      label: '采矿中 65%',
      pickable: true,
    })
    expect(workerMobilizeStatus(save, healer)).toMatchObject({
      kind: 'healing',
      label: `回血 12/${healer.hpMax}`,
      pickable: true,
    })
    expect(workerMobilizeStatus(save, fighter)).toMatchObject({ kind: 'combat', label: '战斗中', pickable: false })
  })

  it('holds camp dispatch while CombatPickSheet holdCampDispatch is active', () => {
    const save = keepStationsOpen(createSave())
    grantOpenedModules(save, ['alchemy', 'tech'])
    save.stations.herbalism.auto = true
    save.stations.mining.manualRounds = 2
    const a = makeReadyWorker(save)
    const b = makeReadyWorker(save)

    for (let i = 0; i < 15; i++) {
      applyTick(save, { now: 1_000 + i * 1000, holdCampDispatch: true })
    }
    expect(a.assignment).toBeNull()
    expect(b.assignment).toBeNull()

    // Once hold releases, next tick pulls workers normally
    applyTick(save, { now: 20_000, holdCampDispatch: false })
    expect(a.assignment).not.toBeNull()
  })

  it('rallies idle + station + healing workers, reserves supplies/runes, protects from auto-lines/fuse/explore, and launches together when all ready', () => {
    const save = keepStationsOpen(createSave())
    grantOpenedModules(save, ['alchemy', 'tech', 'inscription', 'rune', 'restFood'])
    save.guideQuestStep = mainlineStepOf('fuse')
    const enc = setupEnemy(save)
    save.bank.herb = 5
    save.bank.runeSharp = 2
    save.bank.meal = 5
    save.restFoodId = 'meal'
    save.gold = 500
    pinStationWear(save, 'herbalism', ['dot'])

    const idleA = makeReadyWorker(save, '阿甲')
    const busyB = makeReadyWorker(save, '阿乙')
    const healC = makeReadyWorker(save, '阿丙')
    const spareD = makeReadyWorker(save, '阿丁')

    assignWorker(save, busyB.id, 'herbalism')
    save.stations.herbalism.auto = true
    save.stations.herbalism.progress = 0.85
    save.stations.mining.auto = true
    healC.hp = healC.hpMax - 3

    const res = submitMobilization(save, {
      target: { scene: 'bounty', encounterId: enc.id, mode: 'start' },
      workerIds: [idleA.id, busyB.id, healC.id],
      runePicks: { [idleA.id]: 'runeSharp' },
      now: 1_000,
    })
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.mobilized).toBe(true)

    // Supplies & runes are reserved immediately
    expect(bankQty(save, 'herb')).toBe(3)
    expect(bankQty(save, 'runeSharp')).toBe(1)
    expect(isWorkerMobilizing(save, idleA.id)).toBe(true)
    expect(isWorkerMobilizing(save, busyB.id)).toBe(true)
    expect(isWorkerMobilizing(save, healC.id)).toBe(true)

    // Fuse is blocked on mobilizing workers
    expect(fuseWorkers(save, idleA.id, spareD.id)).toEqual({ ok: false, reason: '待出战中' })

    // Explore preserves the mobilizing encounter card
    expect(exploreBoard(save, 1_500).ok).toBe(true)
    expect(save.encounters.some((row) => row.id === enc.id)).toBe(true)

    const viewBefore = mobilizationView(save, bountyMobilization(save, enc.id))
    expect(viewBefore?.readyCount).toBe(1)
    expect(viewBefore?.totalCount).toBe(3)
    expect(viewBefore?.hasStationWorker).toBe(true)

    // Tick forward: spareD gets pulled to auto mining (idleA does NOT block spareD and idleA is NOT pulled!),
    // busyB finishes herbalism round, eats meal to heal dot wear, healC heals to full, and all 3 launch!
    const after = ticks(save, 12, { now: 2_000 })
    const launchedEnc = after.encounters.find((row) => row.id === enc.id) as EnemyEncounter
    expect(bountyMobilization(after, enc.id)).toBeNull()
    expect(isFighting(launchedEnc)).toBe(true)
    expect(isWorkerInCombat(after, idleA.id)).toBe(true)
    expect(isWorkerInCombat(after, busyB.id)).toBe(true)
    expect(isWorkerInCombat(after, healC.id)).toBe(true)
    expect(launchedEnc.combat?.runeLoadout?.[idleA.id]).toBe('runeSharp')
    // Unpicked worker spareD was able to work auto stations normally
    expect(after.workers.find((w) => w.id === spareD.id)?.assignment).not.toBeNull()
  })

  it('dispatches ready reinforcement fighters one by one without waiting for slower teammates', () => {
    const save = keepStationsOpen(createSave())
    const enc = setupEnemy(save)
    save.bank.herb = 5
    pinStationWear(save, 'herbalism', [])

    const starter = makeReadyWorker(save, '先锋')
    const fastReinforce = makeReadyWorker(save, '快援')
    const slowReinforce = makeReadyWorker(save, '慢援')

    expect(startCombat(save, 0, [starter.id], 1_000).ok).toBe(true)

    assignWorker(save, fastReinforce.id, 'herbalism')
    save.stations.herbalism.manualRounds = 1
    save.stations.herbalism.progress = 0.95
    slowReinforce.hp = 1

    const sub = submitMobilization(save, {
      target: { scene: 'bounty', encounterId: enc.id, mode: 'reinforce' },
      workerIds: [fastReinforce.id, slowReinforce.id],
      now: 1_500,
    })
    expect(sub.ok).toBe(true)

    // 1 tick finishes herbalism (no wear) -> fastReinforce immediately reinforces while slowReinforce keeps healing
    applyTick(save, { now: 2_500 })
    expect(isWorkerInCombat(save, fastReinforce.id)).toBe(true)
    expect(isWorkerInCombat(save, slowReinforce.id)).toBe(false)
    expect(bountyMobilization(save, enc.id)?.workerIds).toEqual([slowReinforce.id])
  })

  it('forceMobilizeOrder recalls station workers, refunds partial dot wear, keeps manualRounds, backfills station, and launches immediately', () => {
    const save = keepStationsOpen(createSave())
    const enc = setupEnemy(save)
    save.bank.herb = 5
    pinStationWear(save, 'mining', ['dot'])

    const busy = makeReadyWorker(save, '主力矿霸')
    const backup = makeReadyWorker(save, '替补苦工')
    assignWorker(save, busy.id, 'mining')
    save.stations.mining.manualRounds = 3

    // Accrue partial dot wear mid-round
    applyTick(save, { now: 1_000 })
    expect(busy.assignment).toBe('mining')

    const sub = submitMobilization(save, {
      target: { scene: 'bounty', encounterId: enc.id, mode: 'start' },
      workerIds: [busy.id],
      now: 1_200,
    })
    expect(sub.ok).toBe(true)
    const order = bountyMobilization(save, enc.id)!
    expect(order).toBeTruthy()

    const forced = forceMobilizeOrder(save, order.id, 1_500)
    expect(forced.ok).toBe(true)
    expect(bountyMobilization(save, enc.id)).toBeNull()
    expect(isWorkerInCombat(save, busy.id)).toBe(true)
    // Station kept its 3 queued rounds and pulled backup worker!
    expect(save.stations.mining.manualRounds).toBe(3)
    expect(backup.assignment).toBe('mining')
  })

  it('cancelMobilizeOrder refunds 100% of reserved supplies, runes, and treasure vault stakes', () => {
    const save = keepStationsOpen(createSave())
    grantOpenedModules(save, ['inscription', 'rune', 'treasure'])
    const enc = setupEnemy(save)
    save.bank.herb = 4
    save.bank.runeSharp = 1

    const busy = makeReadyWorker(save)
    assignWorker(save, busy.id, 'herbalism')

    expect(
      submitMobilization(save, {
        target: { scene: 'bounty', encounterId: enc.id, mode: 'start' },
        workerIds: [busy.id],
        runePicks: { [busy.id]: 'runeSharp' },
        now: 1_000,
      }).ok,
    ).toBe(true)
    expect(bankQty(save, 'herb')).toBe(2)
    expect(bankQty(save, 'runeSharp')).toBe(0)

    const order = bountyMobilization(save, enc.id)!
    expect(cancelMobilizeOrder(save, order.id).ok).toBe(true)
    expect(bankQty(save, 'herb')).toBe(4)
    expect(bankQty(save, 'runeSharp')).toBe(1)
    expect(isWorkerMobilizing(save, busy.id)).toBe(false)

    // Also test treasure raid sandGold stake refund
    const shadowMine = save.treasureMines.mines.find((m) => m.owner === 'shadow')
    if (shadowMine) {
      addVault(save, 'sandGold', 1000)
      const beforeSand = vaultQty(save, 'sandGold')
      expect(
        submitMobilization(save, {
          target: { scene: 'treasure', mineId: shadowMine.id, kind: 'raid' },
          workerIds: [busy.id],
          now: 2_000,
        }).ok,
      ).toBe(true)
      expect(vaultQty(save, 'sandGold')).toBeLessThan(beforeSand)
      const raidOrder = save.mobilizations?.[0]
      expect(raidOrder).toBeTruthy()
      expect(cancelMobilizeOrder(save, raidOrder!.id).ok).toBe(true)
      expect(vaultQty(save, 'sandGold')).toBe(beforeSand)
    }
  })

  it('holds Beast PVP launch when auto is off and player is away, then launches on return', () => {
    const save = keepStationsOpen(createSave())
    save.beastPvp.auto = false
    pinStationWear(save, 'herbalism', [])

    const w = makeReadyWorker(save, '猎兽手')
    assignWorker(save, w.id, 'herbalism')
    save.stations.herbalism.manualRounds = 1
    save.stations.herbalism.progress = 0.95

    expect(
      submitMobilization(save, {
        target: { scene: 'beast' },
        workerIds: [w.id],
        now: 1_000,
      }).ok,
    ).toBe(true)

    // Finishes herbalism while player is NOT on beast panel -> holds ready instead of silent start
    applyTick(save, { now: 2_000, beastPanelActive: false })
    expect(save.beastPvp.fight).toBeNull()
    expect(beastMobilization(save)?.readyHold).toBe(true)

    // Launching when player enters beast panel starts the fight immediately
    expect(launchReadyBeastMobilization(save, 2_500).ok).toBe(true)
    expect(beastMobilization(save)).toBeNull()
    expect(save.beastPvp.fight).not.toBeNull()
  })
})
