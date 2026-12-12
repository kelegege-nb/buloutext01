<script setup lang="ts">
withDefaults(
  defineProps<{
    color: string;
    size?: number;
  }>(),
  { size: 8 },
);
</script>

<template>
  <span
    class="course-dot"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background: color,
      boxShadow: `0 0 0 3px ${color}1f`,
    }"
  />
</template>

<style scoped>
.course-dot {
  display: inline-block;
  flex: none;
  border-radius: 999px;
}
</style>
