<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    name: string;
    seed?: string;
    size?: number;
  }>(),
  { seed: '0', size: 28 },
);

const hue = computed(() => {
  const value = Number(props.seed);
  return Number.isFinite(value) ? ((value % 360) + 360) % 360 : 210;
});

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.max(10, Math.round(props.size * 0.42))}px`,
  background: `linear-gradient(135deg, hsl(${hue.value} 52% 74%), hsl(${
    (hue.value + 28) % 360
  } 46% 56%))`,
}));

const initial = computed(() => {
  const trimmed = props.name.trim();
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : '?';
});
</script>

<template>
  <span class="avatar" :style="style" :title="name">{{ initial }}</span>
</template>

<style scoped>
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border-radius: 999px;
  color: #fff;
  font-weight: 600;
  line-height: 1;
  text-shadow: 0 1px 1px rgba(23, 32, 43, 0.16);
  box-shadow:
    inset 0 0 0 2px rgba(255, 255, 255, 0.32),
    0 2px 6px rgba(23, 32, 43, 0.12);
  user-select: none;
}
</style>
