<script setup lang="ts">
import { computed } from 'vue'
import { paintedIconForGlyph, type PaintedIconName } from './paintedIcons'

export type { PaintedIconName }

const props = defineProps<{
  name?: PaintedIconName
  glyph?: string | null
}>()

const resolved = computed<PaintedIconName>(() => props.name ?? paintedIconForGlyph(props.glyph))
</script>

<template>
  <svg class="painted-ico" :class="`p-${resolved}`" viewBox="0 0 16 16" aria-hidden="true">
    <template v-if="resolved === 'coin'">
      <circle cx="8" cy="8" r="6.4" fill="#f6c230" stroke="#4a2a08" stroke-width="1.4" />
      <circle cx="8" cy="8" r="3.9" fill="#ffe27a" stroke="#b9810a" stroke-width="1" />
      <path d="M5.2 4.6C6.4 3.6 8 3.4 9.4 3.8" fill="none" stroke="#fff8d0" stroke-width="1" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'gem'">
      <path d="M3.4 2.6H12.6L15 6.2 8 14.6 1 6.2Z" fill="#46c4f0" stroke="#0e3a5a" stroke-width="1.4" stroke-linejoin="round" />
      <path d="M1 6.2H15M5.6 6.2 8 2.6 10.4 6.2 8 14.4Z" fill="none" stroke="#e6f9ff" stroke-width="0.9" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'gift'">
      <rect x="2" y="6.2" width="12" height="8" rx="1.2" fill="#e2574a" stroke="#4a1008" stroke-width="1.4" />
      <rect x="1.4" y="4" width="13.2" height="3.2" rx="1" fill="#ff8a6a" stroke="#4a1008" stroke-width="1.4" />
      <path d="M8 4V14.2" stroke="#ffd45a" stroke-width="2" />
      <path d="M8 4C6 1.2 3.6 2.6 5.4 4M8 4C10 1.2 12.4 2.6 10.6 4" fill="none" stroke="#4a1008" stroke-width="1.3" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'check'">
      <path d="M2.6 8.6 6.4 12.2 13.4 4.2" fill="none" stroke="#22551a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M2.6 8.6 6.4 12.2 13.4 4.2" fill="none" stroke="#62d94e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'infinity'">
      <path d="M5 5.4C3.2 5.4 2 6.6 2 8S3.2 10.6 5 10.6C7 10.6 9 5.4 11 5.4C12.8 5.4 14 6.6 14 8S12.8 10.6 11 10.6C9 10.6 7 5.4 5 5.4Z" fill="none" stroke="#3a2208" stroke-width="3.2" stroke-linejoin="round" />
      <path d="M5 5.4C3.2 5.4 2 6.6 2 8S3.2 10.6 5 10.6C7 10.6 9 5.4 11 5.4C12.8 5.4 14 6.6 14 8S12.8 10.6 11 10.6C9 10.6 7 5.4 5 5.4Z" fill="none" stroke="#ffd85a" stroke-width="1.5" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'pointer'">
      <path d="M6.8 1.5C7.9 1.5 8.6 2.2 8.6 3.2V6.8L11.8 7.5C13 7.8 13.6 8.8 13.4 10.2L12.7 13.3C12.4 14.3 11.5 14.8 10.4 14.8H6.4C5.1 14.8 4.2 14 3.6 12.8L2.2 9.9C1.7 9 2.2 8 3.2 7.8C4 7.7 4.6 8.2 5 8.9V3.2C5 2.2 5.8 1.5 6.8 1.5Z" fill="#ffd99a" stroke="#4a280a" stroke-width="1.35" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'leaf'">
      <path d="M13.5 2.5C7.5 2.5 3.4 5.8 3.2 11.4L4.6 12.8C10.2 12.6 13.5 8.5 13.5 2.5Z" fill="#4ec444" stroke="#1b4d16" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M2.8 13.4 9.8 6.4" stroke="#c8ff9a" stroke-width="1.2" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'flask'">
      <path d="M6.2 2.2H9.8V5.2L13.2 11.8C13.6 12.8 12.9 14 11.8 14H4.2C3.1 14 2.4 12.8 2.8 11.8L6.2 5.2Z" fill="#a855f7" stroke="#3a165a" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M5.2 2.2H10.8" stroke="#3a165a" stroke-width="1.6" stroke-linecap="round" />
      <circle cx="7" cy="10.6" r="1.1" fill="#f3d4ff" />
      <circle cx="9.6" cy="9.2" r="0.8" fill="#f3d4ff" />
    </template>
    <template v-else-if="resolved === 'bowl'">
      <path d="M2 7.5H14C13.8 11.4 11.4 13.6 8 13.6S2.2 11.4 2 7.5Z" fill="#d97228" stroke="#4a2208" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M4.6 5.2C4.6 3.8 5.6 3.8 5.6 2.4M8 5.2C8 3.8 9 3.8 9 2.4M11.2 5.2C11.2 3.8 12.2 3.8 12.2 2.4" fill="none" stroke="#fff2cf" stroke-width="1.2" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'sword'">
      <path d="M13.5 2.5 11.2 7.2 8.8 4.8Z" fill="#e6f2ff" />
      <path d="M13.8 2.2 7.2 8.8 5.2 6.8 11.8 2.2Z" fill="#d8e6f5" stroke="#2c3a4a" stroke-width="1.3" stroke-linejoin="round" />
      <path d="M4.2 7.8 8.2 11.8M5.4 10.6 2.8 13.2" stroke="#d99a26" stroke-width="1.8" stroke-linecap="round" />
      <circle cx="2.6" cy="13.4" r="1.2" fill="#ffd45a" stroke="#4a2a08" stroke-width="0.9" />
    </template>
    <template v-else-if="resolved === 'shield'">
      <path d="M8 1.8 13.4 3.8V8.2C13.4 11.4 11 13.6 8 14.6 5 13.6 2.6 11.4 2.6 8.2V3.8Z" fill="#4b8ce8" stroke="#1b345c" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M8 3.4 11.6 4.8V8C11.6 10.2 10 11.9 8 12.8 6 11.9 4.4 10.2 4.4 8V4.8Z" fill="none" stroke="#ffd85a" stroke-width="1.1" />
    </template>
    <template v-else-if="resolved === 'pickaxe'">
      <path d="M3 4.2C6.4 1.8 10.8 2.1 13.6 5L12 6.6C9.8 4.6 6.6 4.2 4.2 5.9Z" fill="#9fb4cc" stroke="#243242" stroke-width="1.3" stroke-linejoin="round" />
      <path d="M9.4 5.2 3.2 13.4" stroke="#8c5424" stroke-width="2.4" stroke-linecap="round" />
      <path d="M9.4 5.2 3.2 13.4" stroke="#d99c58" stroke-width="1" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'scroll'">
      <rect x="3.2" y="2.2" width="9.6" height="11.6" rx="1.6" fill="#f6e3b4" stroke="#4a2a08" stroke-width="1.35" />
      <path d="M5.4 5.5H10.6M5.4 8H10.6M5.4 10.5H8.8" stroke="#8a5a2b" stroke-width="1.2" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'flame'">
      <path d="M8.4 1.6C10.8 4.4 13 6.8 13 10A5 5 0 0 1 3 10C3 7.6 4.5 5.8 5.7 4.7 5.7 6.3 6.6 6.9 6.6 6.9 6.2 4.8 7 3.1 8.4 1.6Z" fill="#ff6a1a" stroke="#5a1808" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M8.2 7.2C9.5 8.5 10.2 9.6 10.2 10.8A2.2 2.2 0 0 1 5.8 10.8C5.8 9.4 6.9 8.3 8.2 7.2Z" fill="#ffe266" />
    </template>
    <template v-else-if="resolved === 'crown'">
      <path d="M2 12.6 1.8 5.2 5.2 8.2 8 3.2 10.8 8.2 14.2 5.2 14 12.6Z" fill="#ffd23a" stroke="#5a3208" stroke-width="1.35" stroke-linejoin="round" />
      <circle cx="8" cy="10.2" r="1.2" fill="#e23a3a" />
    </template>
    <template v-else-if="resolved === 'heart'">
      <path d="M8 14C4.2 11.4 1.8 8.8 1.8 5.9A3.4 3.4 0 0 1 8 4.1 3.4 3.4 0 0 1 14.2 5.9C14.2 8.8 11.8 11.4 8 14Z" fill="#f04666" stroke="#5a1024" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M4.4 5.6A1.5 1.5 0 0 1 5.9 4.5" fill="none" stroke="#ffd2dc" stroke-width="1.1" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'horn'">
      <path d="M2.2 9.6C5 9.2 8.6 7.4 12.2 3.2L14 5.2C11.4 9.8 8.2 12.6 3.2 12.8Z" fill="#e8b85a" stroke="#4a2808" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M9.6 6.2 11.4 8.2" stroke="#9e2620" stroke-width="1.4" />
    </template>
    <template v-else-if="resolved === 'flag'">
      <path d="M3.6 2V14.2" stroke="#4a2808" stroke-width="1.8" stroke-linecap="round" />
      <path d="M4.2 2.6H13.4L11.2 6L13.4 9.4H4.2Z" fill="#e24234" stroke="#4a140c" stroke-width="1.3" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'horse'">
      <path d="M4.2 13.8V9.2C4.2 6.2 6.2 3.6 9.2 2.6L11.2 4.6L13.2 6.2L12 8.2L9.4 7.6L10.6 13.8Z" fill="#c97a3a" stroke="#4a240c" stroke-width="1.35" stroke-linejoin="round" />
      <circle cx="9.6" cy="5.2" r="0.8" fill="#2a1606" />
    </template>
    <template v-else-if="resolved === 'wave'">
      <path d="M1.8 11.4C4.2 5.4 8.2 3.4 12.4 5.2C10.2 5.8 9.4 7.4 10.6 8.4C11.8 9.2 13.4 8.6 14.2 9.6V13H1.8Z" fill="#3aa8e8" stroke="#124268" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M4.2 10.2C6 8.6 8 8.6 9.8 10.2" fill="none" stroke="#dff6ff" stroke-width="1.1" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'fish'">
      <path d="M2 8C4.4 4.4 8.6 4.4 11.2 8 8.6 11.6 4.4 11.6 2 8Z" fill="#46b8e0" stroke="#14445c" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M10.8 8 14.2 4.8V11.2Z" fill="#ff9a3a" stroke="#14445c" stroke-width="1.3" stroke-linejoin="round" />
      <circle cx="5.2" cy="7.4" r="0.9" fill="#14445c" />
    </template>
    <template v-else-if="resolved === 'dragon'">
      <path d="M2.6 12.2 3.6 6.2 6.2 3.2 7.8 5.2 10.6 3.2 11.8 6.4 13.8 8.2 11.6 10.4 12.4 13.2 5.2 13.2Z" fill="#d93848" stroke="#4a0e18" stroke-width="1.3" stroke-linejoin="round" />
      <circle cx="8.8" cy="7.6" r="1" fill="#ffe25a" />
    </template>
    <template v-else-if="resolved === 'boar'">
      <ellipse cx="8" cy="8.6" rx="5.4" ry="4.4" fill="#8c5838" stroke="#3a1e0e" stroke-width="1.35" />
      <ellipse cx="8" cy="10.2" rx="2.4" ry="1.6" fill="#d99a78" stroke="#3a1e0e" stroke-width="1" />
      <path d="M4.2 10.6 2.6 8.4M11.8 10.6 13.4 8.4" stroke="#fff6de" stroke-width="1.6" stroke-linecap="round" />
      <circle cx="6" cy="7.2" r="0.8" fill="#2a1606" />
      <circle cx="10" cy="7.2" r="0.8" fill="#2a1606" />
    </template>
    <template v-else-if="resolved === 'fox'">
      <path d="M2.4 3.4 6.2 5.6H9.8L13.6 3.4 12.6 10.2 8 13.8 3.4 10.2Z" fill="#f07e28" stroke="#4a2208" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M5 10.2 8 13.4 11 10.2Z" fill="#fff4df" />
      <circle cx="6.1" cy="8.2" r="0.8" fill="#2a1606" />
      <circle cx="9.9" cy="8.2" r="0.8" fill="#2a1606" />
    </template>
    <template v-else-if="resolved === 'rock'">
      <path d="M2.2 12.4 3.4 6.2 7.6 3.2 12.6 5.4 14 12.4Z" fill="#9aa4b2" stroke="#2c3440" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M7.6 3.2 6.8 8.4 12.6 5.4" fill="none" stroke="#dce4ee" stroke-width="1" />
    </template>
    <template v-else-if="resolved === 'crate'">
      <rect x="2.2" y="2.6" width="11.6" height="10.8" rx="1.2" fill="#c78842" stroke="#4a260a" stroke-width="1.35" />
      <path d="M2.6 8H13.4M8 3V13M3.2 3.6 12.8 12.4" stroke="#6a3a14" stroke-width="1.2" />
    </template>
    <template v-else-if="resolved === 'tower'">
      <path d="M4.2 14V5.6H3V2.8H5.4V4.4H7V2.8H9V4.4H10.6V2.8H13V5.6H11.8V14Z" fill="#b4a696" stroke="#3a2c22" stroke-width="1.3" stroke-linejoin="round" />
      <rect x="6.8" y="9.4" width="2.4" height="4.4" rx="1.2" fill="#5a361a" />
    </template>
    <template v-else-if="resolved === 'moon'">
      <path d="M11.6 11.4A5.2 5.2 0 0 1 5.6 2.8A5.6 5.6 0 1 0 13.2 10.6A4.8 4.8 0 0 1 11.6 11.4Z" fill="#ffe066" stroke="#5a3c08" stroke-width="1.35" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'wrench'">
      <path d="M10.8 2.4A3.4 3.4 0 0 0 7.4 6.6L3 11A1.6 1.6 0 0 0 5.2 13.2L9.6 8.8A3.4 3.4 0 0 0 13.8 5.4L11.8 7.4 9.8 5.4 11.8 3.4A3.2 3.2 0 0 0 10.8 2.4Z" fill="#a8b8c8" stroke="#283442" stroke-width="1.3" stroke-linejoin="round" />
    </template>
    <template v-else-if="resolved === 'target'">
      <circle cx="8" cy="8" r="6.2" fill="#f04a3a" stroke="#4a140c" stroke-width="1.3" />
      <circle cx="8" cy="8" r="3.8" fill="#fff6e0" />
      <circle cx="8" cy="8" r="1.7" fill="#e23a2c" />
    </template>
    <template v-else-if="resolved === 'eye'">
      <path d="M1.6 8C3.6 4.4 6 3.6 8 3.6S12.4 4.4 14.4 8C12.4 11.6 10 12.4 8 12.4S3.6 11.6 1.6 8Z" fill="#fff8e8" stroke="#3a2208" stroke-width="1.35" stroke-linejoin="round" />
      <circle cx="8" cy="8" r="2.6" fill="#3a98e0" stroke="#183a5a" stroke-width="1" />
      <circle cx="8" cy="8" r="1" fill="#182230" />
    </template>
    <template v-else-if="resolved === 'bell'">
      <path d="M8 2.2C5.2 2.2 4 4.6 4 7.8L2.6 11.2H13.4L12 7.8C12 4.6 10.8 2.2 8 2.2Z" fill="#f6c438" stroke="#4a2c08" stroke-width="1.35" stroke-linejoin="round" />
      <circle cx="8" cy="12.6" r="1.4" fill="#d98a18" stroke="#4a2c08" stroke-width="1" />
    </template>
    <template v-else-if="resolved === 'book'">
      <path d="M3 2.4H12.2C13 2.4 13.6 3 13.6 3.8V13.6H4.2C3.5 13.6 3 13 3 12.4Z" fill="#469e52" stroke="#1a4220" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M5.4 5.4H11.2M5.4 8H10.2" stroke="#fff4d0" stroke-width="1.2" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'medal'">
      <path d="M5 1.8 8 6.4 11 1.8H8.6L8 3.2 7.4 1.8Z" fill="#e2463a" stroke="#4a140c" stroke-width="1" stroke-linejoin="round" />
      <circle cx="8" cy="10.2" r="4.2" fill="#ffd23a" stroke="#5a3408" stroke-width="1.35" />
      <path d="M8 7.8 8.7 9.4 10.4 9.6 9.1 10.7 9.5 12.3 8 11.4 6.5 12.3 6.9 10.7 5.6 9.6 7.3 9.4Z" fill="#fff6c8" />
    </template>
    <template v-else-if="resolved === 'boot'">
      <path d="M4.2 2.4H8.6V8.4L13.2 10.2V13.4H3.4V8.8L4.2 8Z" fill="#a86232" stroke="#3a1e0a" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M3.4 11.8H13.2" stroke="#5a3014" stroke-width="1.2" />
    </template>
    <template v-else-if="resolved === 'camp'">
      <path d="M8 2.2 14.2 13.4H1.8Z" fill="#e89a42" stroke="#4a2408" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M8 7.8 10.4 13.4H5.6Z" fill="#4a2408" />
    </template>
    <template v-else-if="resolved === 'seal'">
      <circle cx="8" cy="8" r="5.8" fill="#d9425a" stroke="#4a101c" stroke-width="1.35" />
      <path d="M8 4.4 9.2 6.8 11.8 8 9.2 9.2 8 11.6 6.8 9.2 4.2 8 6.8 6.8Z" fill="#ffd86a" />
    </template>
    <template v-else-if="resolved === 'log'">
      <rect x="2.2" y="5" width="11.6" height="6.2" rx="2.6" fill="#a66634" stroke="#3a1e0a" stroke-width="1.35" />
      <ellipse cx="11.6" cy="8.1" rx="1.8" ry="2.8" fill="#e6b87c" stroke="#3a1e0a" stroke-width="1.1" />
    </template>
    <template v-else-if="resolved === 'fist'">
      <rect x="3" y="4" width="10" height="8.6" rx="2.6" fill="#e24a38" stroke="#4a120a" stroke-width="1.35" />
      <path d="M5.6 4.4V8M8 4.4V8M10.4 4.4V8" stroke="#4a120a" stroke-width="1.1" />
    </template>
    <template v-else-if="resolved === 'helm'">
      <path d="M3 10.6V7.6A5 5 0 0 1 13 7.6V10.6L11.2 13.2H9.2V9.8H6.8V13.2H4.8Z" fill="#88a0b8" stroke="#243242" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M8 2.2V6.8" stroke="#ffd45a" stroke-width="1.5" stroke-linecap="round" />
    </template>
    <template v-else-if="resolved === 'bag'">
      <path d="M5.6 3.4H10.4L9.4 5.4C12 6.4 13.2 8.8 12.8 11.8 12.6 13.2 11.4 14 9.8 14H6.2C4.6 14 3.4 13.2 3.2 11.8 2.8 8.8 4 6.4 6.6 5.4Z" fill="#c98e4e" stroke="#4a280a" stroke-width="1.35" stroke-linejoin="round" />
      <path d="M5.4 5.8H10.6" stroke="#7a4218" stroke-width="1.4" stroke-linecap="round" />
    </template>
    <template v-else>
      <path d="M8 1.6 9.8 6.2 14.4 8 9.8 9.8 8 14.4 6.2 9.8 1.6 8 6.2 6.2Z" fill="#ffe066" stroke="#5a3608" stroke-width="1.3" stroke-linejoin="round" />
    </template>
  </svg>
</template>

<style scoped>
.painted-ico {
  display: inline-block;
  width: 1.15em;
  height: 1.15em;
  vertical-align: -0.2em;
  flex: 0 0 auto;
}
</style>
