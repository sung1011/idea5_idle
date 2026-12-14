<script setup lang="ts">
import { COMBAT_ATTR_KIND, COMBAT_ATTR_LABEL, combatAttrChipStyle } from '../sim/combatAttrs'
import type { CombatAttrId } from '../sim/types'
import { combatAttrIconPaths } from './combatAttrIcons'

defineProps<{
  attr?: CombatAttrId | null
}>()
</script>

<template>
  <i
    class="chip"
    :class="attr ? COMBAT_ATTR_KIND[attr] : 'unknown'"
    :style="attr ? combatAttrChipStyle(attr) : undefined"
    :title="attr ? COMBAT_ATTR_LABEL[attr] : '未揭示'"
    :aria-label="attr ? COMBAT_ATTR_LABEL[attr] : '未揭示'"
    role="img"
  >
    <svg v-if="attr" viewBox="0 0 16 16" aria-hidden="true">
      <path v-for="(d, i) in combatAttrIconPaths(attr)" :key="i" :d="d" />
    </svg>
    <template v-else>?</template>
  </i>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  flex: none;
  flex-shrink: 0;
  box-sizing: border-box;
  width: 20px;
  height: 20px;
  min-width: 20px;
  min-height: 20px;
  max-width: 20px;
  max-height: 20px;
  aspect-ratio: 1;
  padding: 0;
  gap: 0;
  border: 2px solid currentColor;
  border-radius: 6px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 1.5px 0 rgba(58, 34, 8, 0.55);
  background: var(--slot);
  color: var(--ink);
  font-style: normal;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  text-align: center;
}

.chip svg {
  display: block;
  flex: none;
  width: 14px;
  height: 14px;
  fill: currentColor;
  filter: drop-shadow(0 0 0.6px currentColor);
  animation: reveal-in var(--motion) ease;
}

.chip.unknown {
  color: var(--muted);
}

@keyframes reveal-in {
  from {
    opacity: 0;
    transform: scale(0.82);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .chip svg {
    animation: none;
  }
}
</style>
