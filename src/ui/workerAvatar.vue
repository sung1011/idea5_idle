<script setup lang="ts">
import { computed } from 'vue'
import { campAvatarRingStyle, qualityFrameMaterial, workerQualityFrameStyle } from './workerQuality'
import {
  workerAvatarBorderPx,
  workerAvatarPx,
  workerAvatarRace,
  workerRaceAvatarUrl,
  type WorkerAvatarSize,
} from './workerAvatar'

const props = withDefaults(
  defineProps<{
    race?: unknown
    workerId?: string | null
    quality?: unknown
    size?: WorkerAvatarSize
    showNew?: boolean
    ring?: 'camp'
  }>(),
  {
    size: 'sm',
    showNew: false,
    workerId: null,
  },
)

const px = computed(() => workerAvatarPx(props.size))
const frame = computed(() => {
  if (props.ring === 'camp') return campAvatarRingStyle(props.quality, px.value)
  const plain = workerQualityFrameStyle(props.quality)
  return {
    background: plain.background,
    borderColor: plain.borderColor,
    borderWidth: workerAvatarBorderPx(props.size),
    boxShadow: 'none',
  }
})
const material = computed(() => qualityFrameMaterial(props.quality))
const src = computed(() => workerRaceAvatarUrl(workerAvatarRace(props.race, props.workerId)))
</script>

<template>
  <span class="worker-avatar" :class="props.size" :style="{ width: `${px}px`, height: `${px}px` }" aria-hidden="true">
    <span
      class="clip"
      :style="{
        background: frame.background,
        borderColor: frame.borderColor,
        borderWidth: `${frame.borderWidth}px`,
        boxShadow: frame.boxShadow,
      }"
    >
      <img v-if="src" :src="src" alt="" draggable="false" />
    </span>
    <i class="mat-frame" :class="`mat-${material}`" />
    <i v-if="props.showNew" class="worker-new" aria-label="新苦工">NEW</i>
  </span>
</template>

<style scoped>
.worker-avatar {
  position: relative;
  display: inline-block;
  flex: 0 0 auto;
  vertical-align: middle;
}

.clip {
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-style: solid;
  border-radius: 50%;
  box-sizing: border-box;
}

img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
  user-select: none;
}


/* 材质框：压在圆头像外沿，挖空中心只留一圈环。 */
.mat-frame {
  position: absolute;
  inset: -2px;
  z-index: 1;
  border-radius: 50%;
  pointer-events: none;
  --ring: 16%;
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring)), #000 calc(100% - var(--ring) + 0.5px));
  mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring)), #000 calc(100% - var(--ring) + 0.5px));
  filter: drop-shadow(0 0 0.6px #2a1606) drop-shadow(0 1px 0 #2a1606);
}
.mat-rope { background: repeating-conic-gradient(#c79a5b 0 12deg, #8a5a2b 12deg 24deg); }
.mat-vine { background: conic-gradient(#5a3a1c, #3fae3a, #8a5a2b, #2f8f35, #5a3a1c); }
.mat-iron { background: repeating-conic-gradient(#e8e8ee 0 3deg, transparent 3deg 45deg), conic-gradient(#8c929c, #4d525c, #a9afb9, #4d525c, #8c929c); }
.mat-bronze { background: conic-gradient(#f0b36a, #a35f22, #e0954a, #7b4416, #f0b36a); }
.mat-mithril { background: conic-gradient(#d7e4ff, #8d5bd6, #b9a5ff, #6a3fb8, #d7e4ff); }
.mat-lava { background: conic-gradient(#ffb23a, #c43a14, #ff7a1a, #7a1808, #ffb23a); }
.mat-gilded { background: conic-gradient(#fff2a0, #e0a712, #ffd84a, #b9810a, #fff2a0); }
.mat-jade { background: conic-gradient(#ff7a7a, #8c1020, #d4264a, #5c0a18, #ff7a7a); box-shadow: 0 0 5px #ff3a5a88; }
.mat-stargold { background: conic-gradient(#fffbe0, #ffd34a, #fff, #f0b020, #fffbe0); box-shadow: 0 0 6px #ffe27a; }
.mat-prism { background: conic-gradient(#ff5fa8, #ffd34a, #5fe08a, #4ab8ff, #b05fff, #ff5fa8); box-shadow: 0 0 6px #ff9ad0; animation: mat-prism-spin 6s linear infinite; }
@keyframes mat-prism-spin { to { filter: hue-rotate(360deg) drop-shadow(0 0 0.6px #2a1606); } }
@media (prefers-reduced-motion: reduce) { .mat-prism { animation: none; } }

/* 钉在头像右上。营地队列序号占左上，两边不叠。 */
.worker-new {
  position: absolute;
  top: -5px;
  right: -7px;
  z-index: 2;
  padding: 0 3px;
  border: 1px solid #7a1808;
  border-radius: 3px;
  background: linear-gradient(#ff6a3d, #d62828);
  color: #fff8e8;
  font-size: 7px;
  font-style: normal;
  font-weight: 900;
  letter-spacing: 0.02em;
  line-height: 1.25;
  box-shadow: 0 1px 0 #7a1808;
  pointer-events: none;
}
</style>
