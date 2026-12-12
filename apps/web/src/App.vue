<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { RouterView, useRouter } from 'vue-router';
import ToastHost from '@/components/ToastHost.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import {
  registerServiceWorker,
  startReminderScheduler,
  stopReminderScheduler,
} from '@/utils/notifications';

const app = useAppStore();
const ui = useUiStore();
const router = useRouter();

function setAppHeight(): void {
  const height = window.visualViewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
}

function handleOnline(): void {
  ui.setOnline(true);
  void app.syncPending();
  void app.fetchBootstrap(true).catch(() => {
    // 网络不稳定时保留缓存
  });
}

function handleOffline(): void {
  ui.setOnline(false);
}

onMounted(async () => {
  setAppHeight();
  window.addEventListener('resize', setAppHeight);
  window.visualViewport?.addEventListener('resize', setAppHeight);
  window.visualViewport?.addEventListener('scroll', setAppHeight);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  registerServiceWorker();
  await router.isReady();
  await app.restore();
  startReminderScheduler();

  if (ui.online) void app.syncPending();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', setAppHeight);
  window.visualViewport?.removeEventListener('resize', setAppHeight);
  window.visualViewport?.removeEventListener('scroll', setAppHeight);
  window.removeEventListener('online', handleOnline);
  window.removeEventListener('offline', handleOffline);
  stopReminderScheduler();
});
</script>

<template>
  <div id="app-frame" class="app-frame">
    <div v-if="!ui.online" class="offline-strip">
      <span class="dot" />
      离线中 · 录入会先存在本机，联网后自动同步
    </div>

    <RouterView v-slot="{ Component }">
      <Transition name="page" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>

    <ToastHost />
  </div>
</template>
