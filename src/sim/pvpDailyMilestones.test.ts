import { describe, expect, it } from 'vitest'
import { addToBank, itemQty } from './bank'
import { startBeastFight } from './beastPvp'
import { craftBeastOil, craftBoneSoup } from './beastCraft'
import { createSave } from './createSave'
import { grantOpenedModules } from './moduleUnlock'
import {
  beastDailyMilestoneViews,
  beastStationRecipeViews,
  claimBeastDailyMilestone,
  claimHerbDailyMilestone,
  hasClaimablePvpMilestone,
  herbDailyMilestoneViews,
} from './pvpDailyMilestones'
import { spawnWorker } from './recruit'

describe('G6 Herb/Beast PVP 3-tier daily chests & Beast recipe cards', () => {
  it('unlocks and pays Herb PVP daily milestone chests at 2 / 5 / 9 cleared plots', () => {
    const save = createSave()
    grantOpenedModules(save, ['herb'])
    expect(claimHerbDailyMilestone(save, 1).ok).toBe(false)

    save.herbPvp.dayCleared = 5
    expect(hasClaimablePvpMilestone(save)).toBe(true)
    const views = herbDailyMilestoneViews(save)
    expect(views.map((v) => v.claimable)).toEqual([true, true, false])

    const diaBefore = save.diamonds
    const probesBefore = save.herbPvp.probes
    expect(claimHerbDailyMilestone(save, 1).ok).toBe(true)
    expect(claimHerbDailyMilestone(save, 2).ok).toBe(true)
    expect(claimHerbDailyMilestone(save, 2).ok).toBe(false) // duplicate blocked

    expect(save.diamonds).toBe(diaBefore + 26)
    expect(save.herbPvp.probes).toBe(probesBefore + 1)
    expect(save.treasureMines.vault.sandGold).toBe(20)
  })

  it('drops Beast materials immediately from Beast PVP daily chests and links into Cooking/Alchemy recipes', () => {
    const save = createSave()
    grantOpenedModules(save, ['beast'])
    const w1 = spawnWorker(save)
    expect(startBeastFight(save, [w1.id]).ok).toBe(true)

    expect(beastDailyMilestoneViews(save)[0]?.claimable).toBe(true)
    expect(claimBeastDailyMilestone(save, 1).ok).toBe(true)
    expect(itemQty(save, 'beastBone')).toBe(1)
    expect(itemQty(save, 'beastSinew')).toBe(1)

    // Cooking recipe card immediately reflects 1/1 beastBone and crafts Bone Soup once meat is stocked
    addToBank(save, 'meat', 10)
    const cookRecipes = beastStationRecipeViews(save, 'cooking')
    expect(cookRecipes.find((r) => r.id === 'boneSoup')?.canCraft).toBe(true)
    expect(craftBoneSoup(save).ok).toBe(true)
    expect(itemQty(save, 'boneSoup')).toBe(5)

    // Tier 2 chest grants beastFat -> enables Beast Oil in Alchemy
    save.beastPvp.fight = null
    w1.hp = w1.hpMax
    expect(startBeastFight(save, [w1.id]).ok).toBe(true)
    expect(claimBeastDailyMilestone(save, 2).ok).toBe(true)
    expect(itemQty(save, 'beastFat')).toBe(1)

    addToBank(save, 'herb', 10)
    expect(beastStationRecipeViews(save, 'alchemy')[0]?.canCraft).toBe(true)
    expect(craftBeastOil(save).ok).toBe(true)
    expect(itemQty(save, 'beastOil')).toBe(3)
  })
})
