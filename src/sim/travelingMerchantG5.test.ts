import { describe, expect, it } from 'vitest'
import { bankQty } from './bank'
import { createSave } from './createSave'
import { grantOpenedModules } from './moduleUnlock'
import {
  buyMarketGoldSupply,
  buyTravelingMerchantGoldGood,
  gmSummonTravelingMerchant,
  MARKET_GOLD_SUPPLIES,
  merchantGoldShopViews,
} from './travelingMerchant'

describe('G5 Traveling Merchant Gold Shop & Market Gold Supply sinks', () => {
  it('sells green Tier-2 full-HP workers, probes, potions, and runes with per-visit limits that reset on next visit', () => {
    const save = createSave()
    save.gold = 3000
    expect(buyTravelingMerchantGoldGood(save, 'greenRecruit').ok).toBe(false)

    gmSummonTravelingMerchant(save)
    const probesBefore = save.herbPvp.probes

    // Buy 2 green workers (limit 2)
    expect(buyTravelingMerchantGoldGood(save, 'greenRecruit').ok).toBe(true)
    expect(buyTravelingMerchantGoldGood(save, 'greenRecruit').ok).toBe(true)
    expect(buyTravelingMerchantGoldGood(save, 'greenRecruit').ok).toBe(false) // sold out!
    expect(save.workers).toHaveLength(2)
    expect(save.workers[0]!.qualityTier).toBe(2)
    expect(save.workers[0]!.hp).toBe(save.workers[0]!.hpMax)

    // Buy probe, potion, and rune
    expect(buyTravelingMerchantGoldGood(save, 'herbProbe').ok).toBe(true)
    expect(save.herbPvp.probes).toBe(probesBefore + 1)
    expect(buyTravelingMerchantGoldGood(save, 'rarePotion').ok).toBe(true)
    expect(bankQty(save, 'doubleMist')).toBe(2)
    expect(buyTravelingMerchantGoldGood(save, 'rareRune').ok).toBe(true)
    expect(bankQty(save, 'runeBreak')).toBe(1)
    expect(bankQty(save, 'runeSharp')).toBe(1)

    expect(merchantGoldShopViews(save).find((g) => g.id === 'greenRecruit')?.left).toBe(0)

    // Next merchant visit resets per-visit stock caps
    gmSummonTravelingMerchant(save)
    expect(merchantGoldShopViews(save).find((g) => g.id === 'greenRecruit')?.left).toBe(2)
  })

  it('allows spending surplus gold anytime at the Market Gold Supply once market is unlocked', () => {
    const save = createSave()
    save.gold = 1000
    expect(buyMarketGoldSupply(save, 'greenRecruit').ok).toBe(false)

    grantOpenedModules(save, ['market'])
    const res = buyMarketGoldSupply(save, 'greenRecruit')
    expect(res.ok).toBe(true)
    expect(save.gold).toBe(1000 - MARKET_GOLD_SUPPLIES.greenRecruit.priceGold)
    expect(save.workers[0]?.qualityTier).toBe(2)
  })
})
