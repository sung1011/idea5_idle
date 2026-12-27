import { describe, expect, it } from 'vitest'
import fontUrl from '../assets/fonts/titleSubset.woff2?url'
import trialSheetSrc from './trialTowerSheet.vue?raw'

const RAW_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}]/u

const ALL_UI_VUE = import.meta.glob('./*.vue', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('全站零系统 Emoji 与标题字库校验', () => {
  it('所有 .vue 页面模板与样式不包含系统彩色 Emoji', () => {
    const entries = Object.entries(ALL_UI_VUE)
    expect(entries.length).toBeGreaterThan(20)
    const offenders: string[] = []
    for (const [file, content] of entries) {
      if (RAW_EMOJI_RE.test(content)) {
        offenders.push(file)
      }
    }
    expect(offenders).toEqual([])
  })

  it('试炼塔战报文本同样经由 splitRewardTokens 转厚涂图标渲染', () => {
    expect(trialSheetSrc).toContain('splitRewardTokens(state.lastReport)')
  })

  it('标题字体子集 titleSubset.woff2 资源路径解析正常', () => {
    expect(fontUrl).toContain('titleSubset')
    expect(fontUrl).toMatch(/\.woff2($|\?)/)
  })

  it('所有声明 @keyframes 动画的 .vue 组件均提供 prefers-reduced-motion 兜底', () => {
    const missing: string[] = []
    for (const [file, content] of Object.entries(ALL_UI_VUE)) {
      if (/@keyframes\s+[\w-]+/.test(content) && !content.includes('prefers-reduced-motion')) {
        missing.push(file)
      }
    }
    expect(missing).toEqual([])
  })
})
