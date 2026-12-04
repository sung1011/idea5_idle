import { describe, expect, it } from 'vitest'
import {
  BG_THEMES,
  BG_THEME_KEY,
  DEFAULT_BG_THEME,
  bgTheme,
  loadBgTheme,
  normalizeBgTheme,
  saveBgTheme,
} from './bgTheme'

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

describe('bgTheme', () => {
  it('defaults to canyon and normalizes unknown values', () => {
    expect(DEFAULT_BG_THEME).toBe('canyon')
    expect(BG_THEMES.map((item) => item.id)).toEqual(['canyon', 'forge', 'starlight', 'basalt'])
    expect(normalizeBgTheme(undefined)).toBe('canyon')
    expect(normalizeBgTheme('unknown')).toBe('canyon')
    expect(normalizeBgTheme(' FORGE ')).toBe('forge')
    expect(loadBgTheme(memory())).toBe('canyon')
  })

  it('persists selected theme and updates reactive state', () => {
    const store = memory()
    expect(saveBgTheme('starlight', store)).toBe('starlight')
    expect(store.getItem(BG_THEME_KEY)).toBe('starlight')
    expect(loadBgTheme(store)).toBe('starlight')
    expect(bgTheme.value).toBe('starlight')
    saveBgTheme('canyon', store)
  })
})
