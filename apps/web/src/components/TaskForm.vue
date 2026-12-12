<script setup lang="ts">
import { computed, ref } from 'vue';
import { TASK_TYPES, type TaskType } from '@bulou/shared';
import type { CourseDto, TaskPayload } from '@/api/types';
import { toDateTimeInput } from '@/utils/date';
import Icon from './Icon.vue';

const props = withDefaults(
  defineProps<{
    courses: CourseDto[];
    initial?: Partial<TaskPayload>;
    rawText?: string;
    submitLabel?: string;
    compact?: boolean;
  }>(),
  {
    initial: () => ({}),
    rawText: '',
    submitLabel: '保存',
    compact: false,
  },
);

const emit = defineEmits<{ submit: [payload: TaskPayload] }>();

function defaultDue(): string {
  const date = new Date();
  date.setHours(23, 59, 0, 0);
  return toDateTimeInput(date);
}

function stripPrefix(value: string): string {
  return value.replace(/^[^：\n]{1,12}：/, '').trim();
}

const courseId = ref(props.initial.courseId ?? '');
const title = ref(props.initial.title ?? '');
const type = ref<TaskType>((props.initial.type as TaskType) ?? '作业');
const dueInput = ref(
  props.initial.dueAt ? toDateTimeInput(props.initial.dueAt) : defaultDue(),
);
const submitMethod = ref<'online' | 'offline'>(
  props.initial.submitMethod === 'offline' ? 'offline' : 'online',
);
const submitLocation = ref(props.initial.submitLocation ?? '');
const note = ref(stripPrefix(props.initial.note ?? ''));
const error = ref('');

const selectedCourse = computed(
  () => props.courses.find((course) => course.id === courseId.value) ?? null,
);
const canSubmit = computed(
  () => Boolean(courseId.value && title.value.trim() && dueInput.value),
);

function submit(): void {
  if (!courseId.value) {
    error.value = '先选一门课';
    return;
  }
  if (!title.value.trim()) {
    error.value = '给任务起个名字';
    return;
  }
  const due = new Date(dueInput.value);
  if (Number.isNaN(due.getTime())) {
    error.value = '截止时间格式不对';
    return;
  }

  error.value = '';
  emit('submit', {
    courseId: courseId.value,
    title: title.value.trim(),
    type: type.value,
    dueAt: due.toISOString(),
    submitMethod: submitMethod.value,
    submitLocation:
      submitMethod.value === 'offline' ? submitLocation.value.trim() || null : null,
    note: note.value.trim() || null,
    rawText: props.rawText || `${title.value.trim()}（手动录入）`,
  });
}

defineExpose({ submit });
</script>

<template>
  <div class="task-form" :class="{ compact }">
    <div v-if="!courses.length" class="empty-courses">
      <Icon name="book" :size="15" />
      课表还是空的，先去
      <RouterLink to="/timetable" class="link">课表</RouterLink>
      加一门课。
    </div>

    <label class="field">
      <span class="field-label">课程</span>
      <span class="select-wrap">
        <select v-model="courseId" class="field-input">
          <option value="" disabled>选一门课</option>
          <option v-for="course in courses" :key="course.id" :value="course.id">
            {{ course.name }} · {{ course.teacher || '未填老师' }}
          </option>
        </select>
        <Icon name="chevron-down" :size="15" class="select-arrow" />
      </span>
    </label>

    <label class="field">
      <span class="field-label">任务名</span>
      <input
        v-model="title"
        class="field-input"
        type="text"
        maxlength="60"
        placeholder="例如：高数作业"
        autocomplete="off"
      />
    </label>

    <div class="field-row">
      <label class="field">
        <span class="field-label">类型</span>
        <span class="select-wrap">
          <select v-model="type" class="field-input">
            <option v-for="item in TASK_TYPES" :key="item" :value="item">{{ item }}</option>
          </select>
          <Icon name="chevron-down" :size="15" class="select-arrow" />
        </span>
      </label>

      <label class="field">
        <span class="field-label">截止时间</span>
        <input v-model="dueInput" class="field-input mono" type="datetime-local" step="60" />
      </label>
    </div>

    <div class="field">
      <span class="field-label">提交方式</span>
      <div class="segmented">
        <button
          type="button"
          :class="{ active: submitMethod === 'online' }"
          @click="submitMethod = 'online'"
        >
          线上
        </button>
        <button
          type="button"
          :class="{ active: submitMethod === 'offline' }"
          @click="submitMethod = 'offline'"
        >
          线下
        </button>
      </div>
    </div>

    <label v-if="submitMethod === 'offline'" class="field">
      <span class="field-label">交到哪里</span>
      <input
        v-model="submitLocation"
        class="field-input"
        type="text"
        maxlength="100"
        placeholder="例如：实验楼 302"
        autocomplete="off"
      />
    </label>

    <label class="field">
      <span class="field-label">
        备注
        <em class="optional">选填，全班可见</em>
      </span>
      <textarea
        v-model="note"
        class="field-input"
        maxlength="200"
        rows="2"
        placeholder="例如：老师说可以延到周五"
      />
      <span class="counter mono">{{ note.length }}/200</span>
    </label>

    <p v-if="selectedCourse && submitMethod === 'offline' && !submitLocation" class="hint">
      线下提交建议写清楚地点，班里其他人就不用再问。
    </p>

    <p v-if="error" class="error">{{ error }}</p>

    <button class="btn-primary submit" type="button" :disabled="!canSubmit" @click="submit">
      {{ submitLabel }}
    </button>
  </div>
</template>

<style scoped>
.task-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 4px;
}

.task-form.compact {
  gap: 11px;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1.25fr;
  gap: 10px;
}

.select-wrap {
  position: relative;
  display: block;
}

.select-wrap select {
  padding-right: 34px;
}

.select-arrow {
  position: absolute;
  top: 50%;
  right: 12px;
  color: var(--ink-3);
  pointer-events: none;
  transform: translateY(-50%);
}

.optional {
  margin-left: 4px;
  color: var(--ink-3);
  font-style: normal;
  font-weight: 400;
}

.counter {
  align-self: flex-end;
  margin-top: -2px;
  color: var(--ink-3);
  font-size: 9.5px;
}

.empty-courses {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--amber-soft);
  color: var(--amber-ink);
  font-size: 11.5px;
}

.link {
  color: var(--primary);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.hint {
  margin: -4px 0 0;
  color: var(--ink-3);
  font-size: 10.5px;
  line-height: 1.5;
}

.error {
  margin: -2px 0 0;
  color: var(--critical);
  font-size: 11.5px;
}

.submit {
  width: 100%;
  margin-top: 2px;
}
</style>
