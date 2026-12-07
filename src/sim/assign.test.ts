import { describe, expect, it } from 'vitest'
import {
  assignIdleWorker,
  assignRestingToFirstEmpty,
  assignWorker,
  clampStationAssignments,
  restingWorkers,
  withdrawWorker,
} from './assign'
import { beginEnemyCombat } from './combat'
import { createSave } from './createSave'
import { grantOpenedModules } from './moduleUnlock'
import { CAMP_FUSE_ONLY_REASON, canFuseRestWorkers, fuseRestWorkers, fuseWorkers } from './fuse'
import { mainlineStepOf } from './mainlineQuest'
import { spawnWorker } from './recruit'
import { unlockPlayableStations } from './stationUnlock'
import { QUALITY_MAX, STATION_WORKER_CAP } from './tables'
import { ticks } from './tick'
import type { EnemyEncounter } from './types'
import { isFullWorkshopHp, releaseDeadWorker } from './workshopHp'

function roster(n: number) {
  const save = unlockPlayableStations(createSave())
  save.guideQuestStep = mainlineStepOf('fuse')
  for (let i = 0; i < n; i++) spawnWorker(save)
  return save
}

describe('station worker cap', () => {
  it('rejects a second worker at the same station', () => {
    const save = roster(2)
    expect(STATION_WORKER_CAP).toBe(1)
    expect(assignWorker(save, save.workers[0].id, 'mining').ok).toBe(true)
    const second = assignWorker(save, save.workers[1].id, 'mining')
    expect(second).toEqual({ ok: false, reason: '该站最多 1 人' })
    expect(save.workers[1].assignment).toBeNull()
    expect(save.workers.filter((w) => w.assignment === 'mining')).toHaveLength(1)
  })

  it('lets a worker stay when already at a full station', () => {
    const save = roster(1)
    assignWorker(save, save.workers[0].id, 'mining')
    expect(assignWorker(save, save.workers[0].id, 'mining').ok).toBe(true)
    expect(save.workers[0].assignment).toBe('mining')
  })

  it('blocks assigning a worker who is already fighting', () => {
    const save = roster(1)
    const worker = save.workers[0]
    save.encounters[0] = {
      kind: 'enemy',
      id: 'fight',
      label: '试敌',
      quality: 'green',
      needs: { meal: 1 },
      lootGold: 8,
      departed: true,
      combat: null,
      lootClaimed: false,
      enemyRank: 'minion',
      weaknesses: ['fire', 'sword'],
      revealedWeaknesses: [],
    } satisfies EnemyEncounter
    beginEnemyCombat(save.encounters[0] as EnemyEncounter, [worker], 1_000)
    expect(assignWorker(save, worker.id, 'mining')).toEqual({ ok: false, reason: '正在战斗' })
    expect(worker.assignment).toBeNull()
    expect(assignIdleWorker(save, 'mining')).toEqual({ ok: false, reason: '没有空闲苦工' })
  })

  it('withdraws one station worker back to rest', () => {
    const save = roster(2)
    const first = save.workers[0]
    const second = save.workers[1]
    assignWorker(save, first.id, 'herbalism')
    assignWorker(save, second.id, 'alchemy')
    expect(withdrawWorker(save, 'herbalism')).toEqual({ ok: true })
    expect(first.assignment).toBeNull()
    expect(second.assignment).toBe('alchemy')
    expect(save.workers.map((worker) => worker.id)).toEqual([second.id, first.id])
    expect(withdrawWorker(save, 'herbalism')).toEqual({ ok: false, reason: '该站没有苦工' })
  })

  it('blocks assignIdle when the station is full', () => {
    const save = roster(3)
    assignWorker(save, save.workers[0].id, 'cooking')
    expect(assignIdleWorker(save, 'cooking')).toEqual({ ok: false, reason: '该站最多 1 人' })
    expect(save.workers[2].assignment).toBeNull()
  })

  it('rests overflow workers on hydrate clamp', () => {
    const save = roster(3)
    save.workers[0].assignment = 'hunting'
    save.workers[1].assignment = 'hunting'
    save.workers[2].assignment = 'hunting'
    clampStationAssignments(save)
    expect(save.workers.map((w) => w.assignment)).toEqual(['hunting', null, null])
  })
})

describe('rest merge', () => {
  it('merges two same-tier workers in rest and sends the result back to rest', () => {
    const save = roster(2)
    const result = fuseRestWorkers(save, save.workers[0].id, save.workers[1].id)
    expect(result.ok).toBe(true)
    expect(save.fuseDragTipDone).toBe(true)
    expect(save.workers).toHaveLength(1)
    expect(save.workers[0].qualityTier).toBe(2)
    expect(save.workers[0].assignment).toBeNull()
    expect(save.workers[0].hp).toBe(1)
    expect(save.workers[0].hpMax).toBeGreaterThan(1)
  })

  it('refuses a pair when either worker is on duty', () => {
    const save = roster(2)
    assignWorker(save, save.workers[0].id, 'mining')
    expect(canFuseRestWorkers(save, save.workers[0].id, save.workers[1].id)).toBe(false)
    expect(fuseWorkers(save, save.workers[0].id, save.workers[1].id)).toEqual({
      ok: false,
      reason: CAMP_FUSE_ONLY_REASON,
    })
    expect(fuseRestWorkers(save, save.workers[0].id, save.workers[1].id)).toEqual({
      ok: false,
      reason: CAMP_FUSE_ONLY_REASON,
    })
    assignWorker(save, save.workers[1].id, 'inscription')
    expect(fuseWorkers(save, save.workers[0].id, save.workers[1].id)).toEqual({
      ok: false,
      reason: CAMP_FUSE_ONLY_REASON,
    })
    expect(save.workers).toHaveLength(2)
    expect(save.workers[0].assignment).toBe('mining')
    expect(save.workers[1].assignment).toBe('inscription')
  })

  it('parks the new worker at the camp tail after the consumed pair leaves', () => {
    const save = roster(5)
    const [head, second, duty, third, fourth] = save.workers
    expect(assignWorker(save, duty.id, 'herbalism').ok).toBe(true)
    expect(restingWorkers(save).map((worker) => worker.id)).toEqual([head.id, second.id, third.id, fourth.id])

    expect(fuseRestWorkers(save, head.id, second.id).ok).toBe(true)
    const rest = restingWorkers(save)
    const newborn = rest[rest.length - 1]
    expect(newborn?.qualityTier).toBe(2)
    expect(newborn?.assignment).toBeNull()
    expect(newborn?.hp).toBe(1)
    expect(newborn?.hpMax).toBeGreaterThan(1)
    expect(rest.map((worker) => worker.id)).toEqual([third.id, fourth.id, newborn?.id])
    expect(duty.assignment).toBe('herbalism')

    const beside = roster(4)
    const [stillHead, left, right, tail] = beside.workers
    expect(fuseRestWorkers(beside, left.id, right.id).ok).toBe(true)
    const parked = restingWorkers(beside)
    expect(parked.map((worker) => worker.id)).toEqual([stillHead.id, tail.id, parked[parked.length - 1]?.id])
    expect(parked[0]?.id).toBe(stillHead.id)
    expect(parked[parked.length - 1]?.hp).toBe(1)
    expect(isFullWorkshopHp(parked[0]!)).toBe(true)
    expect(assignWorker(beside, parked[parked.length - 1]!.id, 'herbalism')).toEqual({
      ok: false,
      reason: '满血才能上岗',
    })
  })

  it('does not eat camp food on fuse, so the newborn stays at 1 hp', () => {
    const save = roster(3)
    save.restFoodId = 'meal'
    save.bank.meal = 4
    const [head, a, b] = save.workers
    expect(fuseRestWorkers(save, a.id, b.id).ok).toBe(true)
    const rest = restingWorkers(save)
    const newborn = rest[rest.length - 1]
    expect(rest[0]?.id).toBe(head.id)
    expect(newborn?.hp).toBe(1)
    expect(save.bank.meal).toBe(4)
  })

  it('fuses only when both workers are in camp', () => {
    const save = roster(2)
    const [a, b] = save.workers
    expect(canFuseRestWorkers(save, a.id, b.id)).toBe(true)
    assignWorker(save, b.id, 'mining')
    expect(canFuseRestWorkers(save, a.id, b.id)).toBe(false)
    expect(fuseRestWorkers(save, a.id, b.id)).toEqual({ ok: false, reason: CAMP_FUSE_ONLY_REASON })
    expect(save.workers).toHaveLength(2)
    expect(b.assignment).toBe('mining')
  })
})

describe('workshop full hp gate', () => {
  it('rejects wounded or indebted workers and still allows withdraw', () => {
    const save = createSave()
    const worker = spawnWorker(save)
    expect(assignWorker(save, worker.id, 'herbalism')).toEqual({ ok: true })
    grantOpenedModules(save, ['alchemy'])
    worker.hp = worker.hpMax - 1
    expect(assignWorker(save, worker.id, 'alchemy')).toEqual({ ok: false, reason: '满血才能上岗' })
    expect(worker.assignment).toBe('herbalism')
    expect(withdrawWorker(save, 'herbalism')).toEqual({ ok: true })
    worker.hp = worker.hpMax
    worker.fatigueDebt = 0.2
    expect(assignWorker(save, worker.id, 'herbalism')).toEqual({ ok: false, reason: '满血才能上岗' })
  })

  it('skips a wounded head to dispatch the next full-HP worker and rejects when all resting are wounded', () => {
    const partial = createSave()
    grantOpenedModules(partial, ['alchemy'])
    partial.stations.herbalism.auto = true
    const head = spawnWorker(partial)
    const next = spawnWorker(partial)
    head.hp -= 1
    expect(assignRestingToFirstEmpty(partial)).toEqual({ ok: true })
    expect(head.assignment).toBeNull()
    expect(next.assignment).toBe('herbalism')

    const allWounded = createSave()
    grantOpenedModules(allWounded, ['alchemy'])
    allWounded.stations.herbalism.auto = true
    const w1 = spawnWorker(allWounded)
    const w2 = spawnWorker(allWounded)
    w1.hp -= 1
    w2.fatigueDebt = 0.2
    expect(assignRestingToFirstEmpty(allWounded)).toEqual({ ok: false, reason: '满血才能上岗' })
    expect(assignIdleWorker(allWounded, 'herbalism')).toEqual({ ok: false, reason: '满血才能上岗' })

    const save = createSave()
    const idle = spawnWorker(save)
    grantOpenedModules(save, ['alchemy'])
    save.stations.herbalism.auto = true
    save.stations.alchemy.auto = true
    expect(assignRestingToFirstEmpty(save)).toEqual({ ok: true })
    expect(idle.assignment).toBe('herbalism')
  })

  it('fills every open auto station in one tick and skips past a wounded head', () => {
    const open = createSave()
    const first = spawnWorker(open)
    const second = spawnWorker(open)
    grantOpenedModules(open, ['alchemy'])
    open.stations.herbalism.auto = true
    open.stations.alchemy.auto = true
    const filled = ticks(open, 1)
    expect(filled.workers.find((worker) => worker.id === first.id)?.assignment).toBe('herbalism')
    expect(filled.workers.find((worker) => worker.id === second.id)?.assignment).toBe('alchemy')

    const wounded = createSave()
    const head = spawnWorker(wounded)
    const tail = spawnWorker(wounded)
    wounded.stations.herbalism.auto = true
    head.hp -= 1
    const stepped = ticks(wounded, 1)
    expect(stepped.workers.find((worker) => worker.id === head.id)?.assignment).toBeNull()
    expect(stepped.workers.find((worker) => worker.id === tail.id)?.assignment).toBe('herbalism')
  })

  it('puts a withdrawn worker at the tail of the rest list', () => {
    const save = createSave()
    const withdrawn = spawnWorker(save)
    const head = spawnWorker(save)
    const middle = spawnWorker(save)
    expect(assignWorker(save, withdrawn.id, 'herbalism')).toEqual({ ok: true })
    expect(withdrawWorker(save, 'herbalism')).toEqual({ ok: true })
    expect(restingWorkers(save).map((worker) => worker.id)).toEqual([head.id, middle.id, withdrawn.id])
  })

  it('puts a worker who hits 0 HP at the tail of the rest list', () => {
    const save = createSave()
    const fallen = spawnWorker(save)
    const head = spawnWorker(save)
    const middle = spawnWorker(save)
    expect(assignWorker(save, fallen.id, 'herbalism')).toEqual({ ok: true })
    fallen.hp = 0
    releaseDeadWorker(save, 'herbalism', fallen, 1_000)
    expect(fallen.assignment).toBeNull()
    expect(restingWorkers(save).map((worker) => worker.id)).toEqual([head.id, middle.id, fallen.id])
  })
})
