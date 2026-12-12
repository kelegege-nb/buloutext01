<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ParseResult, TaskType } from '@bulou/shared';
import { formatRemaining } from '@bulou/shared';
import type { CourseDto, TaskPayload } from '@/api/types';
import { formatDueDetailed } from '@/utils/date';
import BottomSheet from './BottomSheet.vue';
import CourseDot from './CourseDot.vue';
import Icon from './Icon.vue';
import TaskForm from './TaskForm.vue';

const props = defineProps<{
  open: boolean;
  result: ParseResult | null;
  courses: CourseDto[];
  rawText: string;
  busy?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  confirm: [payload: TaskPayload];
}>();

const editing = ref(false);
const selectedCourseId = ref('');
const selectedType = ref<TaskType>('作业');
const pastConfirmed = ref(false);

const matchedCourse = computed(
  () => props.courses.find((course) => course.id === selectedCourseId.value) ?? null,
);

const dueAt = computed(() => props.result?.entities.dueAt ?? null);
const dueDate = computed(() => (dueAt.value ? new Date(dueAt.value) : null));
const past = computed(() => Boolean(props.result?.pastDate));

const confidencePercent = computed(() =>
  Math.round((props.result?.confidence ?? 0) * 100),
);

const displayTitle = computed(() => {
  const result = props.result;
  if (!result) return '';
  const course = matchedCourse.value;
  if (!result.entities.courseId) {
    if (course) return `${course.name}${selectedType.value}`;
    if (result.entities.courseRaw) return `${result.entities.courseRaw}${selectedType.value}`;
    return selectedType.value;
  }
  return result.entities.title ?? `${course?.name ?? ''}${selectedType.value}`;
});

const dueText = computed(() =>
  dueDate.value ? formatDueDetailed(dueDate.value, new Date()) : '—',
);

const remainingText = computed(() => (dueAt.value ? formatRemaining(dueAt.value, new Date()) : ''));

const canConfirm = computed(
  () =>
    Boolean(selectedCourseId.value && dueAt.value) &&
    (!past.value || pastConfirmed.value),
);

const initialForm = computed<Partial<TaskPayload>>(() => ({
  courseId: selectedCourseId.value,
  title: displayTitle.value,
  type: selectedType.value,
  dueAt: dueAt.value ?? undefined,
  submitMethod: 'online',
  submitLocation: null,
  note: null,
}));

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    editing.value = false;
    selectedCourseId.value = props.result?.entities.courseId ?? '';
    selectedType.value = (props.result?.entities.type as TaskType | null) ?? '作业';
    pastConfirmed.value = false;
  },
);

function startEdit(): void {
  editing.value = true;
}

function backToPreview(): void {
  editing.value = false;
}

function confirm(): void {
  if (!props.result || !dueAt.value || !matchedCourse.value) return;
  emit('confirm', {
    courseId: matchedCourse.value.id,
    title: displayTitle.value,
    type: selectedType.value,
    dueAt: dueAt.value,
    submitMethod: 'online',
    submitLocation: null,
    note: null,
    rawText: props.rawText || displayTitle.value,
  });
}

function onFormSubmit(payload: TaskPayload): void {
  emit('confirm', payload);
}
</script>

<template>
  <BottomSheet
    :open="open"
    :title="editing ? '改一下' : result?.status === 'ready' ? '看懂了' : '差一点'"
    subtitle="一句话录入"
    @close="emit('close')"
  >
    <template v-if="result">
      <div v-if="!editing" class="preview">
        <div class="confidence">
          <div class="confidence-top">
            <span class="mono confidence-label">置信度 {{ confidencePercent }}%</span>
            <span class="confidence-note">
              {{
                result.status === 'ready'
                  ? '课程、任务、时间都对上了'
                  : '高亮的字段可以改'
              }}
            </span>
          </div>
          <div class="confidence-track">
            <span
              :style="{
                width: `${confidencePercent}%`,
                background: result.status === 'ready' ? 'var(--primary)' : 'var(--near)',
              }"
            />
          </div>
        </div>

        <h2 class="task-title">{{ displayTitle }}</h2>

        <div class="entity-list">
          <div class="entity">
            <span class="entity-label">课程</span>
            <div class="entity-value">
              <template v-if="result.entities.courseId">
                <CourseDot :color="matchedCourse?.color ?? '#9AA3AD'" :size="9" />
                <strong>{{ result.entities.courseName }}</strong>
                <span v-if="result.entities.courseSurface" class="surface">
                  {{ result.entities.courseSurface }}
                </span>
              </template>
              <template v-else>
                <span class="chip warn">未匹配</span>
                <span v-if="result.entities.courseRaw" class="raw">
                  {{ result.entities.courseRaw }}
                </span>
              </template>
            </div>
          </div>

          <div class="entity">
            <span class="entity-label">类型</span>
            <div class="entity-value">
              <strong>{{ result.entities.type ?? selectedType }}</strong>
              <span v-if="result.entities.typeInferred" class="chip warn">猜的</span>
            </div>
          </div>

          <div class="entity">
            <span class="entity-label">截止</span>
            <div class="entity-value">
              <strong class="mono due-value">{{ dueText }}</strong>
              <span class="remaining" :class="{ past }">{{ remainingText }}</span>
            </div>
          </div>
        </div>

        <div v-if="!result.entities.courseId && !courses.length" class="no-courses">
          课表还是空的，先去
          <RouterLink to="/timetable" class="no-courses-link">课表</RouterLink>
          加一门课，再回来录任务。
        </div>
        <div v-else-if="!result.entities.courseId" class="course-picker">
          <p class="picker-label">从课表里选一门课，才能保存</p>
          <span class="select-wrap">
            <select v-model="selectedCourseId" class="field-input">
              <option value="" disabled>选择课程</option>
              <option v-for="course in courses" :key="course.id" :value="course.id">
                {{ course.name }}{{ course.teacher ? ` · ${course.teacher}` : '' }}
              </option>
            </select>
            <Icon name="chevron-down" :size="15" class="select-arrow" />
          </span>
        </div>

        <p v-if="result.message" class="message" :class="{ warn: past }">
          {{ result.message }}
        </p>

        <label v-if="past" class="past-check">
          <input v-model="pastConfirmed" type="checkbox" />
          <span>我确认这个时间没写错</span>
        </label>

        <p class="raw-line">原句：{{ rawText }}</p>
      </div>

      <div v-else class="edit">
        <button class="back-link" type="button" @click="backToPreview">
          <Icon name="arrow-left" :size="15" />
          返回预览
        </button>
        <TaskForm
          :courses="courses"
          :initial="initialForm"
          :raw-text="rawText"
          submit-label="保存"
          compact
          @submit="onFormSubmit"
        />
      </div>
    </template>

    <template v-if="!editing" #footer>
      <button class="btn-ghost" type="button" :disabled="busy" @click="startEdit">改一下</button>
      <button
        class="btn-primary grow"
        type="button"
        :disabled="!canConfirm || busy"
        @click="confirm"
      >
        {{ busy ? '加上中…' : past ? '仍然保存' : '对，加上' }}
      </button>
    </template>
  </BottomSheet>
</template>

<style scoped>
.preview {
  padding-bottom: 4px;
}

.confidence {
  margin-bottom: 12px;
}

.confidence-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}

.confidence-label {
  color: var(--primary);
  font-size: 10.5px;
  font-weight: 600;
}

.confidence-note {
  color: var(--ink-3);
  font-size: 10px;
}

.confidence-track {
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: #eef1f5;
}

.confidence-track span {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.4s var(--ease-out);
}

.task-title {
  margin: 0 0 14px;
  color: var(--ink);
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.entity-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 14px;
  background: #f7f8fa;
}

.entity {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.entity-label {
  width: 30px;
  flex: none;
  padding-top: 2px;
  color: var(--ink-3);
  font-size: 10.5px;
}

.entity-value {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: var(--ink);
  font-size: 13px;
}

.entity-value strong {
  font-weight: 600;
}

.surface,
.raw {
  color: var(--ink-3);
  font-size: 10.5px;
}

.chip.warn {
  background: var(--critical-soft);
  color: var(--critical);
}

.due-value {
  font-size: 12.5px;
}

.remaining {
  color: var(--ink-2);
  font-size: 10.5px;
}

.remaining.past {
  color: var(--overdue);
  text-decoration: line-through;
}

.course-picker {
  margin-top: 12px;
}

.no-courses {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 11px;
  background: var(--primary-soft);
  color: var(--primary-ink);
  font-size: 11.5px;
  line-height: 1.6;
}

.no-courses-link {
  color: var(--primary);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.picker-label {
  margin: 0 0 6px;
  color: var(--critical);
  font-size: 11px;
  font-weight: 500;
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

.message {
  margin: 12px 0 0;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--amber-soft);
  color: var(--amber-ink);
  font-size: 11.5px;
  line-height: 1.5;
}

.message.warn {
  background: var(--overdue-soft);
  color: var(--overdue);
}

.past-check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  color: var(--ink-2);
  font-size: 12px;
}

.past-check input {
  width: 15px;
  height: 15px;
  accent-color: var(--primary);
}

.raw-line {
  margin: 14px 0 0;
  color: var(--ink-3);
  font-size: 10px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.edit {
  padding-bottom: 2px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  color: var(--ink-2);
  font-size: 12px;
}

.grow {
  flex: 1;
}
</style>
