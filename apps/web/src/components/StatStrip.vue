<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import RadarMark from './RadarMark.vue';

const props = defineProps<{
  week: number;
  today: number;
  overdue: number;
  weekLabel: string;
  className: string;
}>();

const display = ref({ week: 0, today: 0, overdue: 0 });
let frame = 0;

function animate(): void {
  cancelAnimationFrame(frame);
  const from = { ...display.value };
  const to = { week: props.week, today: props.today, overdue: props.overdue };
  const start = performance.now();

  const tick = (time: number): void => {
    const progress = Math.min(1, (time - start) / 520);
    const eased = 1 - Math.pow(1 - progress, 3);
    display.value = {
      week: Math.round(from.week + (to.week - from.week) * eased),
      today: Math.round(from.today + (to.today - from.today) * eased),
      overdue: Math.round(from.overdue + (to.overdue - from.overdue) * eased),
    };
    if (progress < 1) frame = requestAnimationFrame(tick);
  };

  frame = requestAnimationFrame(tick);
}

onMounted(animate);
watch(() => [props.week, props.today, props.overdue], animate);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <section class="stat-strip card">
    <div class="deco"><RadarMark :size="104" :animated="false" /></div>

    <div class="kicker">
      <span class="mono">{{ weekLabel }}</span>
      <span class="dot" />
      <span class="class-name">{{ className }}</span>
    </div>

    <div class="stats">
      <div class="stat">
        <span class="num mono">{{ display.week }}</span>
        <span class="label">本周待办</span>
      </div>
      <span class="divider" />
      <div class="stat">
        <span class="num mono">{{ display.today }}</span>
        <span class="label">今天到期</span>
      </div>
      <span class="divider" />
      <div class="stat">
        <span class="num mono" :class="{ alert: display.overdue > 0 }">{{ display.overdue }}</span>
        <span class="label">已逾期</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.stat-strip {
  position: relative;
  overflow: hidden;
  padding: 14px 16px 13px;
  background: linear-gradient(180deg, #fff, #fcfdff);
}

.deco {
  position: absolute;
  top: -28px;
  right: -28px;
  opacity: 0.55;
  pointer-events: none;
}

.kicker {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 11px;
  color: var(--ink-3);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.08em;
}

.dot {
  width: 3px;
  height: 3px;
  border-radius: 999px;
  background: var(--ink-3);
  opacity: 0.5;
}

.class-name {
  overflow: hidden;
  max-width: 180px;
  text-overflow: ellipsis;
  white-space: nowrap;
  letter-spacing: 0.02em;
}

.stats {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr auto 1fr;
  align-items: center;
  gap: 8px;
}

.stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.num {
  color: var(--ink);
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1;
}

.num.alert {
  color: var(--overdue);
}

.label {
  color: var(--ink-3);
  font-size: 11px;
  letter-spacing: 0.03em;
}

.divider {
  width: 1px;
  height: 26px;
  background: var(--line);
}
</style>
