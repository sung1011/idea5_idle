/** 全站厚涂粗描边矢量图标映射：统一替换科技树、种族天赋、货币、宝箱、自动线等系统 emoji。 */
export const PAINTED_ICON_NAMES = [
  'coin',
  'gem',
  'gift',
  'check',
  'infinity',
  'pointer',
  'leaf',
  'flask',
  'bowl',
  'sparkle',
  'sword',
  'shield',
  'pickaxe',
  'scroll',
  'flame',
  'crown',
  'heart',
  'horn',
  'flag',
  'horse',
  'wave',
  'fish',
  'dragon',
  'boar',
  'fox',
  'rock',
  'crate',
  'tower',
  'moon',
  'wrench',
  'target',
  'eye',
  'bell',
  'book',
  'medal',
  'boot',
  'camp',
  'seal',
  'log',
  'fist',
  'helm',
  'bag',
] as const

export type PaintedIconName = (typeof PAINTED_ICON_NAMES)[number]

/** 任意历史 emoji 符号映射到对应的厚涂矢量图标名，不改动 sim 层存档与文案数据。 */
export const GLYPH_TO_PAINTED_ICON: Readonly<Record<string, PaintedIconName>> = {
  '🪙': 'coin',
  '💰': 'coin',
  '💎': 'gem',
  '🎁': 'gift',
  '✓': 'check',
  '♾️': 'infinity',
  '♾': 'infinity',
  '👆': 'pointer',
  '🌿': 'leaf',
  '🧪': 'flask',
  '🍜': 'bowl',
  '✨': 'sparkle',
  '⭐': 'sparkle',
  '⚔️': 'sword',
  '⚔': 'sword',
  '🗡️': 'sword',
  '🗡': 'sword',
  '🛡️': 'shield',
  '🛡': 'shield',
  '⛏️': 'pickaxe',
  '⛏': 'pickaxe',
  '📜': 'scroll',
  '📝': 'scroll',
  '📨': 'scroll',
  '🗺️': 'scroll',
  '🗺': 'scroll',
  '🔥': 'flame',
  '🪔': 'flame',
  '👑': 'crown',
  '💖': 'heart',
  '📯': 'horn',
  '📢': 'horn',
  '🚩': 'flag',
  '🐎': 'horse',
  '🏇': 'horse',
  '🐫': 'horse',
  '🌊': 'wave',
  '🐟': 'fish',
  '🐉': 'dragon',
  '🐗': 'boar',
  '🦊': 'fox',
  '🪨': 'rock',
  '📦': 'crate',
  '🗼': 'tower',
  '🏰': 'tower',
  '🌙': 'moon',
  '🔧': 'wrench',
  '♻️': 'wrench',
  '♻': 'wrench',
  '🎯': 'target',
  '👁️': 'eye',
  '👁': 'eye',
  '🔔': 'bell',
  '📗': 'book',
  '📚': 'book',
  '📒': 'book',
  '🏅': 'medal',
  '🪪': 'medal',
  '🤝': 'medal',
  '🏃': 'boot',
  '🏕️': 'camp',
  '🏕': 'camp',
  '🔏': 'seal',
  '💮': 'seal',
  '🪵': 'log',
  '🥊': 'fist',
  '🪖': 'helm',
  '🎒': 'bag',
}

export function paintedIconForGlyph(glyph: string | null | undefined): PaintedIconName {
  if (!glyph) return 'sparkle'
  const trimmed = glyph.trim()
  return GLYPH_TO_PAINTED_ICON[trimmed] ?? 'sparkle'
}

export type RewardToken =
  | { kind: 'icon'; name: PaintedIconName }
  | { kind: 'text'; text: string }

/** 将包含 💎 / 🪙 等符号的短奖品标签拆为图标与纯文本段，便于全厚涂渲染。 */
export function splitRewardTokens(label: string): RewardToken[] {
  const out: RewardToken[] = []
  const re = /(💎|🪙|💰|🎁)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(label)) !== null) {
    if (m.index > last) out.push({ kind: 'text', text: label.slice(last, m.index) })
    out.push({ kind: 'icon', name: paintedIconForGlyph(m[1]) })
    last = re.lastIndex
  }
  if (last < label.length) out.push({ kind: 'text', text: label.slice(last) })
  return out
}
