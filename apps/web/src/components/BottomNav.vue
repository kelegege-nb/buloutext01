<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useAppStore } from '@/stores/app';
import { useNow } from '@/composables/useNow';
import { getTaskStats } from '@/utils/tasks';
import Icon from './Icon.vue';

const route = useRoute();
const app = useAppStore();
const now = useNow(60_000);

const stats = computed(() => getTaskStats(app.allTasks, new Date(now.value)));

const items = [
  {
    to: '/board',
    icon: 'radar',
    label: '看板',
    active: (path: string) => path === '/board' || path.startsWith('/task'),
  },
  {
    to: '/timetable',
    icon: 'book',
    label: '课表',
    active: (path: string) => path.startsWith('/timetable'),
  },
  {
    to: '/report',
    icon: 'chart',
    label: '周报',
    active: (path: string) => path.startsWith('/report'),
  },
  {
    to: '/class',
    icon: 'users',
    label: '班级',
    active: (path: string) => path.startsWith('/class'),
  },
];
</script>

<template>
  <nav class="bottom-nav glass" aria-label="主导航">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="nav-item"
      :class="{ active: item.active(route.path) }"
    >
      <span class="nav-blip" />
      <span class="nav-icon">
        <Icon :name="item.icon" :size="21" />
        <span
          v-if="item.to === '/board' && stats.overdue > 0"
          class="nav-badge"
        >{{ stats.overdue > 9 ? '9+' : stats.overdue }}</span>
      </span>
      <span class="nav-label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: relative;
  z-index: 12;
  display: grid;
  flex: none;
  grid-template-columns: repeat(4, 1fr);
  gap: 2px;
  padding: 6px 10px calc(7px + env(safe-area-inset-bottom));
  box-shadow:
    0 -1px 0 rgba(23, 32, 43, 0.06),
    0 -8px 24px rgba(23, 32, 43, 0.04);
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 0 2px;
  border-radius: 14px;
  color: var(--ink-3);
  transition: color 0.18s ease;
}

.nav-item:hover {
  color: var(--ink-2);
}

.nav-item.active {
  color: var(--primary);
}

.nav-blip {
  width: 12px;
  height: 2px;
  border-radius: 2px;
  background: transparent;
  transition: background 0.18s ease;
}

.nav-item.active .nav-blip {
  background: var(--primary);
}

.nav-icon {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 23px;
}

.nav-label {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
}

.nav-badge {
  position: absolute;
  top: -4px;
  right: -9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--critical);
  color: #fff;
  font-family: var(--font-mono);
  font-size: 8px;
  font-weight: 700;
  line-height: 1;
  box-shadow: 0 0 0 2px var(--glass);
}
</style>
