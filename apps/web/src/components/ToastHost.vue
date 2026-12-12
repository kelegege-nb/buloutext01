<script setup lang="ts">
import { useUiStore } from '@/stores/ui';

const ui = useUiStore();
</script>

<template>
  <div class="toast-host" :class="{ offline: !ui.online }" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="toast in ui.toasts"
        :key="toast.id"
        class="toast glass"
        :class="`tone-${toast.tone}`"
        @click="ui.dismiss(toast.id)"
      >
        <span class="tone-dot" />
        <span class="message">{{ toast.message }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-host {
  position: absolute;
  top: calc(env(safe-area-inset-top) + 12px);
  left: 16px;
  right: 16px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.toast-host.offline {
  top: calc(env(safe-area-inset-top) + 40px);
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 92%;
  padding: 9px 14px;
  border-radius: 999px;
  box-shadow: 0 10px 26px rgba(23, 32, 43, 0.14);
  color: var(--ink);
  font-size: 12px;
  line-height: 1.35;
  pointer-events: auto;
  cursor: pointer;
}

.tone-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 999px;
  background: var(--primary);
}

.tone-success .tone-dot {
  background: var(--calm);
}

.tone-error .tone-dot {
  background: var(--critical);
}

.message {
  min-width: 0;
  overflow-wrap: anywhere;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s var(--ease-out);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-5px) scale(0.97);
}
</style>
