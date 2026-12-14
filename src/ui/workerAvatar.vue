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
    <i class="mat-wrap" :class="`mat-${material}`"><i class="mat-frame" /><i class="mat-gem" /></i>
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


/* 材质框：外层负责发光（filter 在 mask 之前，不能放同一元素），内层挖空成环，顶部宝石靠形状拉开高档位。 */
.mat-wrap {
  position: absolute;
  inset: -2px;
  z-index: 1;
  border-radius: 50%;
  pointer-events: none;
  filter: drop-shadow(0 0 0.7px #2a1606) drop-shadow(0 1px 0 #2a1606) drop-shadow(0 0 var(--glow, 0px) var(--glow-c, transparent));
}
.mat-frame {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  --ring: 21%;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 42%, rgba(0, 0, 0, 0.32)),
    var(--mat);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring)), #000 calc(100% - var(--ring) + 0.5px));
  mask: radial-gradient(farthest-side, transparent calc(100% - var(--ring)), #000 calc(100% - var(--ring) + 0.5px));
}
.mat-gem {
  display: none;
  position: absolute;
  top: -9%;
  left: 50%;
  width: 22%;
  height: 22%;
  transform: translateX(-50%) rotate(45deg);
  border: 1px solid #2a1606;
  border-radius: 2px;
  background: linear-gradient(135deg, #fff, var(--gem, #ccc) 55%);
}
.mat-rope { --mat: repeating-conic-gradient(#d6a965 0 10deg, #8a5a2b 10deg 20deg); }
.mat-vine {
  --mat:
    repeating-conic-gradient(from 8deg, #9be26a 0 7deg, transparent 7deg 36deg),
    conic-gradient(#4a2e14, #3fae3a, #6a4a22, #2f8f35, #4a2e14);
}
.mat-iron {
  --mat:
    repeating-conic-gradient(from -4deg, #f4f4fa 0 8deg, #555a64 8deg 11deg, transparent 11deg 45deg),
    conic-gradient(#8c929c, #4d525c, #a9afb9, #4d525c, #8c929c);
}
.mat-bronze {
  --mat:
    repeating-conic-gradient(from 0deg, rgba(60, 28, 6, 0.55) 0 2deg, transparent 2deg 30deg),
    conic-gradient(#f6c07a, #a35f22, #e8a050, #7b4416, #f6c07a);
  --gem: #5ad0ff;
}
.mat-mithril { --mat: conic-gradient(#e6f0ff, #8d5bd6, #c9b8ff, #6a3fb8, #e6f0ff); --gem: #b24bff; --glow: 3px; --glow-c: #b88bff; }
.mat-lava { --mat: conic-gradient(#ffd24a, #d4421a, #ff8a1a, #8a1c08, #ffd24a); --gem: #ff5a1a; --glow: 3px; --glow-c: #ff7a2a; }
.mat-gilded { --mat: conic-gradient(#fff6b0, #e0a712, #ffe060, #b9810a, #fff6b0); --gem: #ff4a4a; --glow: 3px; --glow-c: #ffd84a; }
.mat-jade { --mat: conic-gradient(#ff8a8a, #8c1020, #e02a50, #5c0a18, #ff8a8a); --gem: #ffe060; --glow: 4px; --glow-c: #ff3a5a; }
.mat-stargold { --mat: conic-gradient(#fffbe0, #ffd34a, #ffffff, #f0b020, #fffbe0); --gem: #7ae0ff; --glow: 4px; --glow-c: #ffe27a; }
.mat-prism {
  --mat: conic-gradient(#ff5fa8, #ffd34a, #5fe08a, #4ab8ff, #b05fff, #ff5fa8);
  --gem: #ffffff;
  --glow: 4px;
  --glow-c: #ff9ad0;
}
.mat-bronze .mat-gem,
.mat-mithril .mat-gem,
.mat-lava .mat-gem,
.mat-gilded .mat-gem,
.mat-jade .mat-gem,
.mat-stargold .mat-gem,
.mat-prism .mat-gem { display: block; }
.mat-gilded .mat-gem,
.mat-jade .mat-gem { width: 26%; height: 26%; }
.mat-stargold .mat-gem,
.mat-prism .mat-gem { width: 30%; height: 30%; }
.mat-prism .mat-frame { animation: mat-prism-spin 6s linear infinite; }
@keyframes mat-prism-spin { to { filter: hue-rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .mat-prism .mat-frame { animation: none; } }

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
