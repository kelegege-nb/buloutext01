<script setup lang="ts">
import { useRouter } from 'vue-router';
import Icon from './Icon.vue';

withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    back?: boolean;
  }>(),
  { subtitle: '', back: false },
);

const router = useRouter();

function goBack(): void {
  if (window.history.length > 1) router.back();
  else router.push('/board');
}
</script>

<template>
  <div class="page-header">
    <button v-if="back" class="icon-btn back" aria-label="返回" @click="goBack">
      <Icon name="arrow-left" :size="20" />
    </button>

    <div class="titles">
      <p v-if="subtitle" class="subtitle">{{ subtitle }}</p>
      <h1 class="title">{{ title }}</h1>
    </div>

    <div class="right">
      <slot name="right" />
    </div>
  </div>
</template>

<style scoped>
.page-header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
}

.back {
  flex: none;
  margin-left: -8px;
}

.titles {
  min-width: 0;
}

.subtitle {
  margin: 0 0 2px;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.title {
  margin: 0;
  color: var(--ink);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.right {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}
</style>
