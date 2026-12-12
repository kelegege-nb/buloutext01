<script setup lang="ts">
withDefaults(
  defineProps<{
    value: number;
    color?: string;
    height?: number;
  }>(),
  { color: 'var(--primary)', height: 4 },
);
</script>

<template>
  <div class="track" :style="{ height: `${height}px` }">
    <span
      class="fill"
      :style="{
        width: `${Math.max(0, Math.min(1, value)) * 100}%`,
        background: color,
      }"
    />
  </div>
</template>

<style scoped>
.track {
  width: 100%;
  overflow: hidden;
  border-radius: 999px;
  background: #eef1f5;
}

.fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}
</style>
