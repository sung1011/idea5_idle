/** 底栏页签 + 工坊竖签：16×16 单色 path，与战斗属性图标同语言（currentColor）。 */
export const DOCK_ICON_IDS = ['workshop', 'encounters', 'pvp', 'tech'] as const
export const STATION_ICON_IDS = [
  'herbalism',
  'alchemy',
  'hunting',
  'cooking',
  'mining',
  'inscription',
] as const

export type DockIconId = (typeof DOCK_ICON_IDS)[number]
export type StationIconId = (typeof STATION_ICON_IDS)[number]
export type ExtraIconId = 'fishing' | 'forging'
export type UiIconId = DockIconId | StationIconId | ExtraIconId | 'workers'

export const UI_ICON_PATHS: Record<UiIconId, readonly string[]> = {
  workshop: [
    'M.8 6.8 2.2 4.5 3.2 5.6 8 1.5 12.8 5.6 13.8 4.5 15.2 6.8 13.7 7.8 8 3.3 2.3 7.8Z',
    'M2.8 7.8 8 4 13.2 7.8V14.6H9.6V10H6.4V14.6H2.8Z',
  ],
  workers: [
    'M8 1.8A2.6 2.6 0 1 1 8 7 2.6 2.6 0 1 1 8 1.8',
    'M2.8 2.3 5 4.4 4.1 5.4C3 4.5 2.5 3.4 2.8 2.3ZM13.2 2.3C13.5 3.4 13 4.5 11.9 5.4L11 4.4Z',
    'M2.4 14.6C2.8 10.6 5 8.6 8 8.6S13.2 10.6 13.6 14.6Z',
  ],
  encounters: [
    'M7.25 1H8.75V9.1H10.7V10.5H8.75V13.4L8 14.9 7.25 13.4V10.5H5.3V9.1H7.25Z',
    'M2.1 3.3 6 2V7.9H4.1V11.2C2.8 9.9 2.1 8 2.1 5.8Z',
    'M13.9 3.3V5.8C13.9 8 13.2 9.9 11.9 11.2V7.9H10V2Z',
  ],
  pvp: [
    'M2.1 13.3 11.7 3.7 12.9 4.9 3.3 14.5Z',
    'M8.5 2C11.2 1.2 13.9 2.5 14.6 5.2 13.2 5.9 11.6 5.9 10.2 4.9L9.4 4.1C8.5 3.3 8.2 2.6 8.5 2Z',
    'M13.9 13.3 4.3 3.7 3.1 4.9 12.7 14.5Z',
    'M7.5 2C4.8 1.2 2.1 2.5 1.4 5.2 2.8 5.9 4.4 5.9 5.8 4.9L6.6 4.1C7.5 3.3 7.8 2.6 7.5 2Z',
  ],
  tech: [
    'M8 3.1 9.3 6.7 12.9 8 9.3 9.3 8 12.9 6.7 9.3 3.1 8 6.7 6.7Z',
    'M8 1 13.3 3.4 12.4 4.5 8 2.5 3.6 4.5 2.7 3.4Z',
    'M8 15 2.7 12.6 3.6 11.5 8 13.5 12.4 11.5 13.3 12.6Z',
    'M1.5 5.2 2.9 5.8V10.2L1.5 10.8ZM14.5 5.2V10.8L13.1 10.2V5.8Z',
  ],
  mining: [
    'M2.5 3.8C6.1 1.1 10.8 1.5 13.9 4.6L12.5 6C10 3.7 6.4 3.3 3.5 5.4Z',
    'M8.7 4.4 10.2 5.8 3.3 14.5 1.8 13.2Z',
    'M11.1 9.5 13 7.5 14.8 10.8 13.6 14.5H10.1L9.5 11.9Z',
  ],
  inscription: [
    'M2 3 3.8 1.4H9.6L11.4 3V14.6H2ZM6.8 4.1 4.5 8.5H6.8L5.5 12.5 9.5 7.5H7.2L8.6 4.1Z',
    'M13.3 1.8 13.9 3.5 15.6 4.1 13.9 4.7 13.3 6.4 12.7 4.7 11 4.1 12.7 3.5Z',
  ],
  forging: [
    'M2 3 3.8 1.4H9.6L11.4 3V14.6H2ZM6.8 4.1 4.5 8.5H6.8L5.5 12.5 9.5 7.5H7.2L8.6 4.1Z',
    'M13.3 1.8 13.9 3.5 15.6 4.1 13.9 4.7 13.3 6.4 12.7 4.7 11 4.1 12.7 3.5Z',
  ],
  hunting: [
    'M3.1 1.5C8.9 2.1 12.4 5.6 13 11.4L11.4 11.7C10.9 6.8 8 3.9 2.9 3.2Z',
    'M2.2 12.6 11.5 3.3 10.2 2.9 14.5 1.5 13.1 5.8 12.7 4.5 3.4 13.8Z',
    'M1.3 13.5 2.9 11.9 4.1 13.1 2.5 14.7Z',
  ],
  cooking: [
    'M5.6 1.3C6.5 2.3 6.5 3.5 5.5 4.7L4.4 4C5 3.2 5 2.5 4.5 1.9ZM9.9 1.1C10.8 2.1 10.8 3.3 9.8 4.5L8.7 3.8C9.3 3 9.3 2.3 8.8 1.7Z',
    'M2.4 5.5H13.6V6.9H2.4Z',
    'M1.1 7.4H14.9V9H13.4V10.7A4.2 4.2 0 0 1 9.2 14.8H6.8A4.2 4.2 0 0 1 2.6 10.7V9H1.1Z',
  ],
  herbalism: [
    'M8 1.1C10.2 3.3 10.3 6.1 8 8.3 5.7 6.1 5.8 3.3 8 1.1Z',
    'M2 5.1C4.9 4.7 6.9 6.3 7.2 9.2 4.3 9.5 2.3 7.9 2 5.1Z',
    'M14 5.1C13.7 7.9 11.7 9.5 8.8 9.2 9.1 6.3 11.1 4.7 14 5.1Z',
    'M7.25 8.4H8.75V13.4H11.5V14.8H4.5V13.4H7.25Z',
  ],
  alchemy: [
    'M5.7 1.2H10.3V2.7H5.7Z',
    'M4.8 3.1H11.2V4.4H9.9L13.4 10.6A4.1 4.1 0 0 1 9.8 14.8H6.2A4.1 4.1 0 0 1 2.6 10.6L6.1 4.4H4.8Z',
    'M13.5 2.2 14 3.5 15.3 4 14 4.5 13.5 5.8 13 4.5 11.7 4 13 3.5Z',
  ],
  fishing: [
    'M1.75 8C4.55 4.7 10.05 4.5 13.15 8 10.05 11.5 4.55 11.3 1.75 8Z',
    'M13.15 8 15.15 5.35V10.65Z',
    'M4.55 7.15H5.75V8.35H4.55Z',
  ],
}

export function uiIconPaths(id: UiIconId): readonly string[] {
  return UI_ICON_PATHS[id]
}

export function hasUiIcon(id: string): id is UiIconId {
  return Object.prototype.hasOwnProperty.call(UI_ICON_PATHS, id)
}

export function allUiIconsReady(): boolean {
  return [...DOCK_ICON_IDS, ...STATION_ICON_IDS].every(
    (id) => UI_ICON_PATHS[id].some((d) => d.length > 0),
  )
}
