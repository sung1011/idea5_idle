<script setup lang="ts">
/** 厚涂粗描边徽标，替代系统 emoji：金币 / 钻石 / 礼盒 / 对勾。 */
export type PaintedIconName = 'coin' | 'gem' | 'gift' | 'check'
defineProps<{ name: PaintedIconName }>()
</script>

<template>
  <svg class="painted-ico" :class="`p-${name}`" viewBox="0 0 16 16" aria-hidden="true">
    <template v-if="name === 'coin'">
      <circle cx="8" cy="8" r="6.4" fill="#f6c230" stroke="#4a2a08" stroke-width="1.4" />
      <circle cx="8" cy="8" r="3.9" fill="#ffe27a" stroke="#b9810a" stroke-width="1" />
      <path d="M5.2 4.6C6.4 3.6 8 3.4 9.4 3.8" fill="none" stroke="#fff8d0" stroke-width="1" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'gem'">
      <path d="M3.4 2.6H12.6L15 6.2 8 14.6 1 6.2Z" fill="#46c4f0" stroke="#0e3a5a" stroke-width="1.4" stroke-linejoin="round" />
      <path d="M1 6.2H15M5.6 6.2 8 2.6 10.4 6.2 8 14.4Z" fill="none" stroke="#e6f9ff" stroke-width="0.9" stroke-linejoin="round" />
    </template>
    <template v-else-if="name === 'gift'">
      <rect x="2" y="6.2" width="12" height="8" rx="1.2" fill="#e2574a" stroke="#4a1008" stroke-width="1.4" />
      <rect x="1.4" y="4" width="13.2" height="3.2" rx="1" fill="#ff8a6a" stroke="#4a1008" stroke-width="1.4" />
      <path d="M8 4V14.2" stroke="#ffd45a" stroke-width="2" />
      <path d="M8 4C6 1.2 3.6 2.6 5.4 4M8 4C10 1.2 12.4 2.6 10.6 4" fill="none" stroke="#4a1008" stroke-width="1.3" stroke-linecap="round" />
    </template>
    <path v-else d="M3 8.6 6.6 12 13 4.4" fill="none" stroke="#3d8a34" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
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
