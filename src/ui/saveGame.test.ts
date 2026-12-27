import { describe, expect, it } from 'vitest'
import { createSave } from '../sim/createSave'
import { START_TECH_POINTS } from '../sim/tables'
import { hydrateLoadedSave, loadSave, persistSave, SAVE_KEY } from './saveGame'

function memory(): Storage {
  const bag = new Map<string, string>()
  return {
    get length() {
      return bag.size
    },
    clear() {
      bag.clear()
    },
    getItem(key: string) {
      return bag.has(key) ? bag.get(key)! : null
    },
    key(index: number) {
      return [...bag.keys()][index] ?? null
    },
    removeItem(key: string) {
      bag.delete(key)
    },
    setItem(key: string, value: string) {
      bag.set(key, value)
    },
  }
}

describe('save migration', () => {
  it('keeps bank qty and drops capacity', () => {
    const raw = {
      ...createSave(),
      bank: { ore: 250, wood: 10 },
      capacity: { ore: 200, total: 1000 },
      stations: {
        ...createSave().stations,
        mining: { ...createSave().stations.mining, stallReason: 'fullOutput' as never },
      },
    }
    const save = hydrateLoadedSave(raw)
    expect(save?.bank.ore).toBe(250)
    expect(save?.bank.wood).toBe(10)
    expect((save as { capacity?: unknown } | null)?.capacity).toBeUndefined()
    expect(save?.stations.mining.stallReason).toBeNull()
  })

  it('reads items when bank is missing', () => {
    const raw = {
      ...createSave(),
      bank: undefined,
      items: { fish: 7, meal: 2 },
    }
    const save = hydrateLoadedSave(raw)
    expect(save?.bank.fish).toBe(7)
    expect(save?.bank.meal).toBe(2)
  })

  it('round-trips qty through persist / load', () => {
    const store = memory()
    const save = createSave()
    save.bank.ore = 333
    persistSave(save, store)
    expect(store.getItem(SAVE_KEY)).toContain('"ore":333')
    const loaded = loadSave(store)
    expect(loaded?.bank.ore).toBe(333)
  })

  it('fills missing worker slots and rests woodcutters / fishers', () => {
    const raw = {
      ...createSave(),
      workers: [
        { id: 'w-1', name: '旧木', assignment: 'woodcutting' },
        { id: 'w-2', assignment: 'smithing', toolId: 'tool', foodItemId: 'meal', foodCount: 2, prodBuff: { effectId: 'prodSpeed', mul: 1.2, durationS: 60 } },
        { id: 'w-3', assignment: 'fishing' },
      ],
      stations: {
        mining: { progress: 0.2, stallReason: null, completed: 1, resonanceStreak: 0 },
        woodcutting: { progress: 0.8, stallReason: null, completed: 9, resonanceStreak: 0 },
      },
    }
    const save = hydrateLoadedSave(raw)
    expect(save?.workers).toHaveLength(3)
    expect(save?.workers[2].assignment).toBeNull()
    expect(save?.workers[0].assignment).toBeNull()
    expect(save?.workers[0].foodSlot).toBeNull()
    expect(save?.workers[0].qualityTier).toBe(1)
    expect(save?.workers[0].hp).toBe(save?.workers[0].hpMax)
    expect(save?.workers[1].qualityTier).toBe(1)
    expect(save?.workers[1].assignment).toBeNull()
    expect(save?.workers[1].foodSlot).toBeNull()
    expect(save?.bank.meal).toBe(2)
    expect(save?.restFoodId).toBeNull()
    expect((save?.stations.mining as { selectedToolId?: unknown }).selectedToolId).toBeNull()
    expect(save?.bank.tool).toBeUndefined()
    expect((save?.bank.wildCrystal ?? 0) >= 2).toBe(true)
    expect((save?.bank.runeSharp ?? 0) >= 1).toBe(true)
    expect(save?.workers[1].foodSlot).toBeNull()
    expect(save?.stations.hunting).toBeTruthy()
    expect(save?.stations.herbalism).toBeTruthy()
    expect(save?.stations.alchemy).toBeTruthy()
    expect(save?.stations.inscription).toBeTruthy()
    expect((save?.stations as { woodcutting?: unknown } | undefined)?.woodcutting).toBeUndefined()
    expect((save?.stations as { fishing?: unknown } | undefined)?.fishing).toBeUndefined()
    expect((save?.stations as { forging?: unknown } | undefined)?.forging).toBeUndefined()
    expect(save?.stations.mining.miningNode?.nodeHp).toBe(20)
    expect(save?.rngState).toBe(raw.rngState)
    expect(save?.forgedTools).toEqual([])
    expect(save?.stations.hunting.selectedCategory).toBe('copper')
    expect(save?.potionSlots).toEqual([null, null, null, null])
    expect(save?.workerQualityRev).toBe(2)
    expect(save?.knightLevel).toBe(1)
    expect(save?.techPoints).toBe(START_TECH_POINTS)
    expect(save?.unlockedTechIds).toEqual([])
  })

  it('migrates old gray-table quality tiers once and stamps the new rev', () => {
    const raw = {
      ...createSave(),
      workerQualityRev: undefined,
      workers: [
        { id: 'w-1', qualityTier: 1, assignment: null, foodSlot: null },
        { id: 'w-2', qualityTier: 2, assignment: null, foodSlot: null },
        { id: 'w-3', qualityTier: 7, assignment: null, foodSlot: null },
        { id: 'w-4', qualityTier: 8, assignment: null, foodSlot: null },
      ],
    }
    delete (raw as { workerQualityRev?: number }).workerQualityRev
    const save = hydrateLoadedSave(raw)
    expect(save?.workers.map((w) => w.qualityTier)).toEqual([1, 1, 6, 8])
    expect(save?.workerQualityRev).toBe(2)

    const again = hydrateLoadedSave(save)
    expect(again?.workers.map((w) => w.qualityTier)).toEqual([1, 1, 6, 8])
    expect(again?.workerQualityRev).toBe(2)
  })

  it('does not remap already-new quality tiers', () => {
    const raw = {
      ...createSave(),
      workerQualityRev: 2,
      workers: [
        { id: 'w-1', qualityTier: 2, assignment: null, foodSlot: null },
        { id: 'w-2', qualityTier: 7, assignment: null, foodSlot: null },
      ],
    }
    const save = hydrateLoadedSave(raw)
    expect(save?.workers.map((w) => w.qualityTier)).toEqual([2, 7])
    expect(save?.workerQualityRev).toBe(2)
  })

  it('moves worker tools onto the matching station and rests overflow assignees', () => {
    const raw = {
      ...createSave(),
      workers: [
        { id: 'w-1', assignment: 'mining', toolSlot: { itemId: 'tool', matchStationId: 'mining', affixes: [], effects: [] } },
        { id: 'w-2', assignment: 'mining', toolSlot: { itemId: 'ironTool', matchStationId: 'mining', affixes: [], effects: [] } },
        { id: 'w-3', assignment: 'mining' },
      ],
    }
    const save = hydrateLoadedSave(raw)
    expect((save?.stations.mining as { selectedToolId?: unknown }).selectedToolId).toBeNull()
    expect(save?.bank.tool).toBeUndefined()
    expect(save?.bank.ironTool).toBeUndefined()
    expect((save?.bank.wildCrystal ?? 0) >= 5).toBe(true)
    expect((save?.bank.runeSharp ?? 0) >= 1).toBe(true)
    expect(save?.workers.map((w) => w.assignment)).toEqual([null, null, null])
    expect(save?.workers.every((w) => !('toolSlot' in w) || (w as { toolSlot?: unknown }).toolSlot == null)).toBe(true)
  })

  it('converts old station tools and selectedToolId into wildCrystal', () => {
    const store = memory()
    const save = createSave()
    save.stations.cooking.stationLevel = 5
    save.bank.cookingTool01 = 2
    persistSave(save, store)
    const loaded = loadSave(store)
    expect((loaded?.stations.cooking as { selectedToolId?: unknown }).selectedToolId).toBeNull()
    expect(loaded?.bank.cookingTool01).toBeUndefined()
    expect((loaded?.bank.wildCrystal ?? 0) >= 4).toBe(true)

    const legacy = hydrateLoadedSave({
      ...createSave(),
      stations: {
        cooking: {
          stationLevel: 5,
          toolSlot: {
            itemId: 'tool',
            matchStationId: 'cooking',
            affixes: [],
            effects: [{ effectId: 'prodSpeed', value: 1.25, source: 'tool' }],
          },
        },
      },
    })
    expect((legacy?.stations.cooking as { selectedToolId?: unknown }).selectedToolId).toBeNull()
    expect(legacy?.bank.tool).toBeUndefined()
    expect((legacy?.bank.wildCrystal ?? 0) >= 2).toBe(true)
  })

  it('hydrates missing tech fields and drops unknown old ids without granting slot majors', () => {
    const raw = {
      ...createSave(),
      techPoints: 7.8,
      unlockedTechIds: ['workshopLog', 'skipMe', 'artisanManual'],
    }
    const save = hydrateLoadedSave(raw)
    expect(save?.techPoints).toBe(7)
    expect(save?.knightLevel).toBe(1)
    expect(save?.unlockedTechIds).toEqual([])
    expect(save?.techLevels).toEqual({})
    expect(save?.encounters).toHaveLength(2)
    expect(save?.marketEncounters).toHaveLength(2)

    const old = {
      ...createSave(),
    }
    delete (old as { techPoints?: number }).techPoints
    delete (old as { knightLevel?: number }).knightLevel
    delete (old as { unlockedTechIds?: string[] }).unlockedTechIds
    const hydrated = hydrateLoadedSave(old)
    expect(hydrated?.techPoints).toBe(START_TECH_POINTS)
    expect(hydrated?.knightLevel).toBe(1)
    expect(hydrated?.unlockedTechIds).toEqual([])
    expect(hydrated?.techLevels).toEqual({})

    const skipped = hydrateLoadedSave({
      ...createSave(),
      unlockedTechIds: ['apprenticeNotes'],
    })
    expect(skipped?.unlockedTechIds).toEqual([])
    expect(skipped?.techLevels).toEqual({})

    const aliased = hydrateLoadedSave({
      ...createSave(),
      techPoints: undefined,
      inspiration: 4.2,
      unlockedTechIds: ['workshopLog', 'apprenticeNotes', 'slagRecycle'],
    })
    expect(aliased?.techPoints).toBe(0)
    expect(aliased?.knightLevel).toBe(1)
    expect(aliased?.unlockedTechIds).toEqual(['slagRecycle'])
    expect(aliased?.techLevels).toEqual({ slagRecycle: 1 })

    const mappedSlot = hydrateLoadedSave({
      ...createSave(),
      unlockedTechIds: ['pathOutpost', 'workshopRules'],
    })
    expect(mappedSlot?.unlockedTechIds).toEqual(['workshopRules', 'pathOutpost'])
    expect(mappedSlot?.techLevels).toEqual({ workshopRules: 1, pathOutpost: 1 })
    expect(mappedSlot?.encounters).toHaveLength(3)
    expect(mappedSlot?.marketEncounters).toHaveLength(2)

    const store = memory()
    const leveled = createSave()
    leveled.techPoints = 12
    leveled.techLevels = { workshopCrest: 3, knightCrest: 3 }
    leveled.unlockedTechIds = ['workshopCrest', 'knightCrest']
    persistSave(leveled, store)
    const reloaded = loadSave(store)
    expect(reloaded?.techLevels).toEqual({ workshopCrest: 1, knightCrest: 1 })
    expect(reloaded?.unlockedTechIds).toEqual(['workshopCrest', 'knightCrest'])

    const backfill = hydrateLoadedSave({
      ...createSave(),
      techPoints: 4,
      knightLevel: 1,
      stations: {
        ...createSave().stations,
        mining: { ...createSave().stations.mining, stationLevel: 3 },
      },
    })
    expect(backfill?.knightLevel).toBe(1)
    expect(backfill?.knightXp).toBe(0)
    expect(backfill?.techPoints).toBe(4)

    const legacyPlayed = {
      ...createSave(),
      techPoints: 9,
      stations: {
        ...createSave().stations,
        mining: { ...createSave().stations.mining, stationLevel: 5 },
      },
    }
    delete (legacyPlayed as { knightLevel?: number }).knightLevel
    const legacy = hydrateLoadedSave(legacyPlayed)
    expect(legacy?.knightLevel).toBe(1)
    expect(legacy?.techPoints).toBe(9)

    const oldOnePoint = hydrateLoadedSave({
      ...createSave(),
      techPoints: 1,
    })
    expect(oldOnePoint?.techPoints).toBe(1)
    expect(oldOnePoint?.techPoints).not.toBe(START_TECH_POINTS)
  })

  it('keeps installed potion slots through persist / load', () => {
    const store = memory()
    const save = createSave()
    save.bank.salve = 2
    save.potionSlots = ['salve', null, null, null]
    persistSave(save, store)
    const loaded = loadSave(store)
    expect(loaded?.potionSlots).toEqual(['salve', null, null, null])
  })

  it('maps leftover generic potion stock and slots to salve', () => {
    const save = hydrateLoadedSave({
      ...createSave(),
      bank: { potion: 4 },
      potionSlots: ['potion', null, null, null],
    })
    expect(save?.bank.potion).toBeUndefined()
    expect(save?.bank.salve).toBe(4)
    expect(save?.potionSlots).toEqual(['salve', null, null, null])
  })

  it('hydrates the workshop HP efficiency tip flag', () => {
    const missing = { ...createSave() }
    delete (missing as { workshopHpEfficiencyTipShown?: boolean }).workshopHpEfficiencyTipShown
    expect(hydrateLoadedSave(missing)?.workshopHpEfficiencyTipShown).toBe(false)

    const store = memory()
    const save = createSave()
    save.workshopHpEfficiencyTipShown = true
    persistSave(save, store)
    expect(loadSave(store)?.workshopHpEfficiencyTipShown).toBe(true)

    const shown = hydrateLoadedSave({
      ...createSave(),
      workshopHpEfficiencyTipShown: true,
    })
    expect(shown?.workshopHpEfficiencyTipShown).toBe(true)

    const dirty = hydrateLoadedSave({
      ...createSave(),
      workshopHpEfficiencyTipShown: 'yes' as unknown as boolean,
    })
    expect(dirty?.workshopHpEfficiencyTipShown).toBe(false)
  })

  it('hydrates the fuse drag tip flag', () => {
    const missing = { ...createSave() }
    delete (missing as { fuseDragTipDone?: boolean }).fuseDragTipDone
    expect(hydrateLoadedSave(missing)?.fuseDragTipDone).toBe(false)

    const store = memory()
    const save = createSave()
    save.fuseDragTipDone = true
    persistSave(save, store)
    expect(loadSave(store)?.fuseDragTipDone).toBe(true)

    const dirty = hydrateLoadedSave({
      ...createSave(),
      fuseDragTipDone: 'yes' as unknown as boolean,
    })
    expect(dirty?.fuseDragTipDone).toBe(false)
  })

  it('keeps guide quest fields through persist / load', () => {
    const store = memory()
    const save = createSave()
    save.guideQuestStep = 4
    save.starterCopperPawnDone = true
    persistSave(save, store)
    const loaded = loadSave(store)
    expect(loaded?.guideQuestStep).toBe(4)
    expect(loaded?.starterCopperPawnDone).toBe(true)
    expect(loaded?.guideQuestStats.marketDeals).toBe(0)
  })

  it('drops leftover assist workers on persist and hydrate', () => {
    const store = memory()
    const save = createSave()
    save.workers.push({
      id: 'assist-guest',
      name: '助战·阿木',
      qualityTier: 3,
      assignment: null,
      foodSlot: null,
      fatigueDebt: 0,
      isNew: false,
      hp: 32,
      hpMax: 32,
      level: 2,
      xp: 0,
      combatAttrs: [],
      guest: true,
    })
    persistSave(save, store)
    expect(store.getItem(SAVE_KEY) ?? '').not.toContain('assist-guest')
    const loaded = loadSave(store)
    expect(loaded?.workers.some((w) => w.id === 'assist-guest')).toBe(false)

    const sneaked = hydrateLoadedSave({
      ...createSave(),
      workers: [
        { id: 'w-1', qualityTier: 1 },
        { id: 'assist-guest', qualityTier: 4, guest: true },
      ],
    })
    expect(sneaked?.workers.map((w) => w.id)).toEqual(['w-1'])
  })

  it('fills missing diamonds to 0 and does not refill a spent balance', () => {
    const missing = { ...createSave() }
    delete (missing as { diamonds?: number }).diamonds
    expect(hydrateLoadedSave(missing)?.diamonds).toBe(0)

    const spent = hydrateLoadedSave({
      ...createSave(),
      diamonds: 0,
    })
    expect(spent?.diamonds).toBe(0)

    const kept = hydrateLoadedSave({
      ...createSave(),
      diamonds: 17,
    })
    expect(kept?.diamonds).toBe(17)
  })

  it('falls back to 见习酋长 and keeps a custom player name', () => {
    const missing = { ...createSave() }
    delete (missing as { playerName?: string }).playerName
    expect(hydrateLoadedSave(missing)?.playerName).toBe('见习酋长')
    expect(hydrateLoadedSave({ ...createSave(), playerName: '' })?.playerName).toBe('见习酋长')
    expect(hydrateLoadedSave({ ...createSave(), playerName: '  ' })?.playerName).toBe('见习酋长')
    expect(hydrateLoadedSave({ ...createSave(), playerName: '见习勇者' })?.playerName).toBe('见习酋长')
    expect(hydrateLoadedSave({ ...createSave(), playerName: '旅人甲' })?.playerName).toBe('旅人甲')
  })

  it('falls back to the helm avatar and keeps a known custom one', () => {
    const missing = { ...createSave() }
    delete (missing as { playerAvatarId?: string }).playerAvatarId
    expect(hydrateLoadedSave(missing)?.playerAvatarId).toBe('helm')
    expect(hydrateLoadedSave({ ...createSave(), playerAvatarId: 'nope' })?.playerAvatarId).toBe('helm')
    expect(hydrateLoadedSave({ ...createSave(), playerAvatarId: 'crown' })?.playerAvatarId).toBe('crown')
  })

  it('hydrates legacy saves missing emblems, trialTower, bloodlineLocks, and dailyCommissions safely', () => {
    const legacy = { ...createSave() } as Record<string, unknown>
    delete legacy.emblemInventory
    delete legacy.emblemDust
    delete legacy.bloodlineLocks
    delete legacy.trialTower
    delete legacy.dailyCommissions
    const workers = (legacy.workers as { qualityTier: number; emblems?: unknown }[]) ?? []
    if (workers[0]) {
      workers[0].qualityTier = 5
      workers[0].emblems = ['titanStrike', 'bogusEmblem', 'swiftWind'] // 紫档上限1槽，应裁去非法与溢出项
    }

    const hydrated = hydrateLoadedSave(legacy as unknown as ReturnType<typeof createSave>)
    expect(hydrated).toBeTruthy()
    expect(hydrated?.emblemInventory).toEqual({})
    expect(hydrated?.emblemDust).toBe(0)
    expect(hydrated?.bloodlineLocks).toBe(0)
    expect(hydrated?.trialTower).toEqual({ highestFloor: 0, lastSweepDay: null, lastReport: null })
    expect(hydrated?.dailyCommissions?.slots).toHaveLength(3)
    if (hydrated?.workers[0]) {
      expect(hydrated.workers[0].emblems).toEqual(['titanStrike'])
    }
  })
})
