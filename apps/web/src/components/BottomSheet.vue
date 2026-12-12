<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';
import Icon from './Icon.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    subtitle?: string;
    maxHeight?: string;
  }>(),
  { title: '', subtitle: '', maxHeight: '88%' },
);

const emit = defineEmits<{ close: [] }>();

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close');
}

watch(
  () => props.open,
  (open) => {
    if (open) document.addEventListener('keydown', onKeydown);
    else document.removeEventListener('keydown', onKeydown);
  },
);

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
  <Teleport to="#app-frame">
    <Transition name="sheet">
      <div
        v-if="open"
        class="sheet-root"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '底部面板'"
      >
        <div class="sheet-backdrop" @click="emit('close')" @touchmove.prevent />
        <div class="sheet-panel" :style="{ maxHeight }" @click.stop>
          <div class="sheet-grabber" />

          <header v-if="title" class="sheet-head">
            <div class="titles">
              <p v-if="subtitle" class="sheet-subtitle">{{ subtitle }}</p>
              <h2 class="sheet-title">{{ title }}</h2>
            </div>
            <button class="icon-btn" aria-label="关闭" @click="emit('close')">
              <Icon name="x" :size="18" />
            </button>
          </header>

          <div class="sheet-body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="sheet-footer">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet-root {
  position: absolute;
  inset: 0;
  z-index: 60;
}

.sheet-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(23, 32, 43, 0.34);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}

.sheet-panel {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 18px calc(18px + env(safe-area-inset-bottom));
  border-radius: 24px 24px 0 0;
  background: #fff;
  box-shadow: var(--shadow-sheet);
}

.sheet-grabber {
  width: 36px;
  height: 4px;
  flex: none;
  margin: 0 auto 10px;
  border-radius: 999px;
  background: rgba(23, 32, 43, 0.14);
}

.sheet-head {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
}

.titles {
  min-width: 0;
}

.sheet-subtitle {
  margin: 0 0 2px;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.sheet-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.sheet-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.sheet-body::-webkit-scrollbar {
  display: none;
}

.sheet-footer {
  display: flex;
  flex: none;
  gap: 9px;
  padding-top: 12px;
}
</style>
