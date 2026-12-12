<script setup lang="ts">
import BottomNav from './BottomNav.vue';

withDefaults(
  defineProps<{
    showNav?: boolean;
  }>(),
  { showNav: true },
);
</script>

<template>
  <div class="shell">
    <header v-if="$slots.header" class="shell-head">
      <slot name="header" />
    </header>

    <main class="shell-scroll">
      <slot />
    </main>

    <div v-if="$slots.dock" class="shell-dock">
      <slot name="dock" />
    </div>

    <BottomNav v-if="showNav" />
  </div>
</template>

<style scoped>
.shell-dock {
  position: relative;
  z-index: 11;
  flex: none;
}
</style>
