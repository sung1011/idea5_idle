<script setup lang="ts">
import type { BeastKind } from '../sim/types'

const props = defineProps<{
  kind: BeastKind | 'oil'
}>()

const PATHS: Record<BeastKind | 'oil', readonly string[]> = {
  boar: [
    'M8 2.2 9.8 4.2 12.6 2.8 12.1 5.8 14.2 8.2 12.8 11.8 10.4 13.8H5.6L3.2 11.8 1.8 8.2 3.9 5.8 3.4 2.8 6.2 4.2ZM5.3 7.6 4.4 8.6 6.1 9.2ZM10.7 7.6 9.9 9.2 11.6 8.6Z',
    'M1.2 9.8C1 7.6 2.2 6.2 3.2 6.8 2.7 8.4 3.1 9.8 4.6 10.8L3.7 12.1C2.1 11.6 1.3 10.8 1.2 9.8ZM14.8 9.8C14.7 10.8 13.9 11.6 12.3 12.1L11.4 10.8C12.9 9.8 13.3 8.4 12.8 6.8 13.8 6.2 15 7.6 14.8 9.8Z',
  ],
  wolf: [
    'M3.2 1.4 6.1 4.4H9.9L12.8 1.4 13.4 6.2 15 8.8 12.4 11.2 10.2 14.6H5.8L3.6 11.2 1 8.8 2.6 6.2ZM5.1 7.4 4.3 8.6 6.3 8.9ZM10.9 7.4 9.7 8.9 11.7 8.6Z',
  ],
  stag: [
    'M1.8 1.4 3.2 4.4 5.2 2.8 4.8 5.2 6.6 6.2H9.4L11.2 5.2 10.8 2.8 12.8 4.4 14.2 1.4 14.8 3.2 12.6 6.8 13.4 9.4 10.2 14.8H5.8L2.6 9.4 3.4 6.8 1.2 3.2ZM5.6 8.4 4.8 9.4 6.4 9.8ZM10.4 8.4 9.6 9.8 11.2 9.4Z',
  ],
  oil: [
    'M6.2 1.6h3.6v2.2H6.2Z',
    'M5.1 4.2h5.8l.8 1.4v7.2c0 1.3-1.4 2.4-3.7 2.4s-3.7-1.1-3.7-2.4V5.6Z',
  ],
}
</script>

<template>
  <svg class="beast-ico" viewBox="0 0 16 16" aria-hidden="true">
    <path v-for="(d, index) in PATHS[props.kind]" :key="index" :d="d" fill="currentColor" />
  </svg>
</template>

<style scoped>
.beast-ico {
  width: 28px;
  height: 28px;
  display: block;
}
</style>
