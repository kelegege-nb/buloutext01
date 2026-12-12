<script setup lang="ts">
import { ref, watch } from 'vue';
import BottomSheet from './BottomSheet.vue';

const props = defineProps<{
  open: boolean;
  taskTitle?: string;
}>();

const emit = defineEmits<{
  close: [];
  submit: [reason: string];
}>();

const reasons = ['时间不对', '课程不对', '重复任务', '其他'];
const reason = ref('');

watch(
  () => props.open,
  (open) => {
    if (open) reason.value = '';
  },
);

function submit(): void {
  const value = reason.value.trim();
  if (!value) return;
  emit('submit', value);
}
</script>

<template>
  <BottomSheet :open="open" title="举报错误" subtitle="会记录是谁提的" @close="emit('close')">
    <p v-if="taskTitle" class="report-title">{{ taskTitle }}</p>

    <div class="reasons">
      <button
        v-for="item in reasons"
        :key="item"
        class="reason-chip"
        :class="{ active: reason === item }"
        type="button"
        @click="reason = item"
      >
        {{ item }}
      </button>
    </div>

    <textarea
      v-model="reason"
      class="field-input report-input"
      rows="3"
      maxlength="200"
      placeholder="具体哪里不对？"
    />

    <template #footer>
      <button class="btn-ghost" type="button" @click="emit('close')">取消</button>
      <button class="btn-primary grow" type="button" :disabled="!reason.trim()" @click="submit">
        提交举报
      </button>
    </template>
  </BottomSheet>
</template>

<style scoped>
.report-title {
  margin: 0 0 10px;
  color: var(--ink);
  font-size: 14px;
  font-weight: 600;
}

.reasons {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 12px;
}

.reason-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 9px;
  background: #f1f3f6;
  color: var(--ink-2);
  font-size: 11.5px;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.reason-chip.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.report-input {
  width: 100%;
}

.grow {
  flex: 1;
}
</style>
