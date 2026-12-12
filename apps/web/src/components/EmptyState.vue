<script setup lang="ts">
import RadarMark from './RadarMark.vue';
import Icon from './Icon.vue';

withDefaults(
  defineProps<{
    variant?: 'empty' | 'clear';
  }>(),
  { variant: 'empty' },
);

const emit = defineEmits<{ try: [text: string] }>();

const examples = ['下周三交高数作业', '明天晚上英语作文截止', '月底交大物实验报告'];
</script>

<template>
  <div class="empty-state">
    <div class="mark">
      <RadarMark :size="104" :animated="variant === 'empty'" />
    </div>

    <template v-if="variant === 'empty'">
      <h2 class="title">班里还没有人录任务，你可以是第一个</h2>
      <p class="sub">一句话就行，不用选日期、不用选课程</p>

      <div class="examples">
        <button
          v-for="example in examples"
          :key="example"
          class="example"
          type="button"
          @click="emit('try', example)"
        >
          <span class="plus"><Icon name="plus" :size="13" /></span>
          <span>{{ example }}</span>
        </button>
      </div>
    </template>

    <template v-else>
      <h2 class="title">眼前没有要交的，往下看看更远</h2>
      <p class="sub">超过两周的任务收在“更远”里，不占视线</p>
    </template>
  </div>
</template>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 26px 10px 18px;
  text-align: center;
  animation: fade-up 0.5s var(--ease-out) both;
}

.mark {
  margin-bottom: 6px;
  opacity: 0.9;
}

.title {
  max-width: 280px;
  margin: 0;
  color: var(--ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.55;
}

.sub {
  margin: 7px 0 18px;
  color: var(--ink-3);
  font-size: 11.5px;
  line-height: 1.5;
}

.examples {
  display: flex;
  width: 100%;
  max-width: 320px;
  flex-direction: column;
  gap: 8px;
}

.example {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px 13px;
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-card);
  color: var(--ink-2);
  font-size: 12.5px;
  text-align: left;
  transition:
    transform 0.18s var(--ease-out),
    box-shadow 0.18s ease;
}

.example:hover {
  transform: translateY(-1px);
  box-shadow: var(--shadow-lift);
}

.plus {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex: none;
  border-radius: 7px;
  background: var(--primary-soft);
  color: var(--primary);
}
</style>
