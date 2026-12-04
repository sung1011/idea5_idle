import { ref } from 'vue'

export const BG_THEME_KEY = 'idea5IdleBgTheme'

export const BG_THEMES = [
  {
    id: 'canyon',
    label: '赤岩峡谷',
    sub: '黄昏暖阳',
    themeColor: '#2a1208',
    swatch: 'linear-gradient(135deg, #f5bd62 0%, #c85624 56%, #4a1e0c 100%)',
  },
  {
    id: 'forge',
    label: '炉火工坊',
    sub: '木石暖灯',
    themeColor: '#1a0e08',
    swatch: 'linear-gradient(135deg, #f0a43c 0%, #6e3b18 55%, #221208 100%)',
  },
  {
    id: 'starlight',
    label: '灰谷星夜',
    sub: '篝火营地',
    themeColor: '#0e142c',
    swatch: 'linear-gradient(135deg, #68d8c8 0%, #4456b8 52%, #141a38 100%)',
  },
  {
    id: 'basalt',
    label: '黑石战桌',
    sub: '玄武暗石',
    themeColor: '#16110f',
    swatch: 'linear-gradient(135deg, #a87e52 0%, #483c36 52%, #1c1614 100%)',
  },
] as const

export type BgThemeId = (typeof BG_THEMES)[number]['id']

export const DEFAULT_BG_THEME: BgThemeId = 'canyon'

const VALID_IDS = new Set<string>(BG_THEMES.map((item) => item.id))

export function normalizeBgTheme(raw: unknown): BgThemeId {
  if (typeof raw !== 'string') return DEFAULT_BG_THEME
  const trimmed = raw.trim().toLowerCase()
  return VALID_IDS.has(trimmed) ? (trimmed as BgThemeId) : DEFAULT_BG_THEME
}

function storageOf(storage?: Storage | null): Storage | null {
  if (storage) return storage
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

export function loadBgTheme(storage?: Storage | null): BgThemeId {
  const store = storageOf(storage)
  if (!store) return DEFAULT_BG_THEME
  try {
    return normalizeBgTheme(store.getItem(BG_THEME_KEY))
  } catch {
    return DEFAULT_BG_THEME
  }
}

export function applyBgThemeToDom(themeId: BgThemeId) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.bgTheme = themeId
  const meta = document.querySelector('meta[name="theme-color"]')
  const entry = BG_THEMES.find((item) => item.id === themeId)
  if (meta && entry) meta.setAttribute('content', entry.themeColor)
}

export const bgTheme = ref<BgThemeId>(loadBgTheme())
applyBgThemeToDom(bgTheme.value)

export function saveBgTheme(nextId: unknown, storage?: Storage | null): BgThemeId {
  const normalized = normalizeBgTheme(nextId)
  const store = storageOf(storage)
  if (store) {
    try {
      store.setItem(BG_THEME_KEY, normalized)
    } catch {
      // quota / private mode
    }
  }
  bgTheme.value = normalized
  applyBgThemeToDom(normalized)
  return normalized
}
