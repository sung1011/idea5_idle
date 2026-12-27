<script setup lang="ts">
import ActButton from './actButton.vue'
import {
  ADD_TO_HOME_BUBBLE_BODY,
  ADD_TO_HOME_EXTERNAL_TIP,
  ADD_TO_HOME_IOS_STEPS,
  ADD_TO_HOME_LABEL,
  ADD_TO_HOME_WAIT_TIP,
  type AddToHomeGuide,
} from './addToHome'

defineProps<{
  anchor: HTMLElement | null
  guide: AddToHomeGuide | null
}>()

const emit = defineEmits<{ close: []; add: [] }>()
</script>

<template>
  <aside class="home-banner" role="status" :aria-label="ADD_TO_HOME_LABEL">
    <div class="banner-row">
      <div class="banner-copy">
        <p class="head">{{ ADD_TO_HOME_LABEL }}</p>
        <p class="body">{{ ADD_TO_HOME_BUBBLE_BODY }}</p>
      </div>
      <div class="banner-acts">
        <ActButton v-if="!guide" class="add-btn" icon="check" kind="primary" tone="produce" @click="emit('add')">添加</ActButton>
        <button type="button" class="x" aria-label="关闭" @click="emit('close')">×</button>
      </div>
    </div>
    <ol v-if="guide === 'ios'" class="steps">
      <li v-for="step in ADD_TO_HOME_IOS_STEPS" :key="step">{{ step }}</li>
    </ol>
    <p v-else-if="guide === 'external'" class="guide-tip">{{ ADD_TO_HOME_EXTERNAL_TIP }}</p>
    <p v-else-if="guide === 'wait'" class="guide-tip">{{ ADD_TO_HOME_WAIT_TIP }}</p>
  </aside>
</template>

<style scoped>
/* 流式置顶横条：位于顶栏 HUD 与主页面之间，彻底避免浮层遮挡工坊/PVE/PVP 顶栏交互按钮。 */
.home-banner {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 4px 8px 0;
  padding: 6px 10px;
  border: 2px solid var(--gold-deep);
  border-radius: 12px;
  background:
    var(--paper-grain),
    var(--wood-face);
  background-blend-mode: multiply, normal;
  box-shadow: 0 2px 0 var(--gold-deep);
  color: var(--ink);
}

.banner-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.banner-copy {
  min-width: 0;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
}

.head {
  margin: 0;
  font-family: var(--font-display);
  font-size: 14px;
  letter-spacing: 0.04em;
  line-height: 1.25;
}

.body {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
  color: #5a3818;
}

.banner-acts {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 6px;
}

.add-btn {
  padding: 4px 10px;
  min-height: 30px;
  font-size: 12px;
}

.x {
  width: 28px;
  min-width: 28px;
  height: 28px;
  min-height: 28px;
  padding: 0;
  border-radius: 999px;
  font-size: 16px;
  line-height: 1;
}

.guide-tip {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.35;
}

.steps {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0;
  padding: 0 0 0 1.1em;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.35;
}
</style>
