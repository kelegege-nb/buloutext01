<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { formatRemaining, getUrgency } from '@bulou/shared';
import type { TaskDto } from '@/api/types';
import { formatDue } from '@/utils/date';
import { taskProgress } from '@/utils/tasks';
import Icon from './Icon.vue';
import CourseDot from './CourseDot.vue';
import ProgressBar from './ProgressBar.vue';
import SwipeRow from './SwipeRow.vue';

const props = defineProps<{
  task: TaskDto;
  now: number;
  index: number;
}>();

const emit = defineEmits<{
  open: [];
  toggle: [done: boolean];
  snooze: [];
  report: [];
}>();

const swipe = ref<InstanceType<typeof SwipeRow> | null>(null);
const completing = ref(false);
let timerA: number | undefined;
let timerB: number | undefined;

const urgency = computed(() => getUrgency(props.task.dueAt, new Date(props.now)));
const dueText = computed(() => formatDue(new Date(props.task.dueAt), new Date(props.now)));
const remainingText = computed(() =>
  props.task.myDone ? '已完成' : formatRemaining(props.task.dueAt, new Date(props.now)),
);
const progress = computed(() => taskProgress(props.task));
const isPending = computed(() => Boolean(props.task.pending));
const activeOverdue = computed(() => urgency.value.isOverdue && !props.task.myDone);

function onCheck(): void {
  if (isPending.value) {
    emit('toggle', true);
    return;
  }
  if (props.task.myDone) {
    emit('toggle', false);
    return;
  }

  completing.value = true;
  timerA = window.setTimeout(() => {
    emit('toggle', true);
  }, 300);
  timerB = window.setTimeout(() => {
    completing.value = false;
  }, 700);
}

function onActionComplete(): void {
  if (props.task.myDone) {
    emit('toggle', false);
    return;
  }
  onCheck();
}

onBeforeUnmount(() => {
  if (timerA) window.clearTimeout(timerA);
  if (timerB) window.clearTimeout(timerB);
});
</script>

<template>
  <SwipeRow ref="swipe" :disabled="isPending">
    <template #actions="{ close }">
      <button
        class="swipe-action complete"
        type="button"
        @click.stop="close(); onActionComplete()"
      >
        <Icon name="check" :size="18" />
        <span>{{ task.myDone ? '撤销' : '完成' }}</span>
      </button>
      <button class="swipe-action snooze" type="button" @click.stop="close(); emit('snooze')">
        <Icon name="bell" :size="17" />
        <span>稍后</span>
      </button>
      <button class="swipe-action report" type="button" @click.stop="close(); emit('report')">
        <Icon name="flag" :size="17" />
        <span>举报</span>
      </button>
    </template>

    <article
      class="task-card card"
      :class="{ done: task.myDone, completing, pending: isPending, overdue: activeOverdue }"
      :style="{ '--urgency': task.myDone ? '#C3CAD3' : urgency.color, '--i': index }"
      @click="emit('open')"
    >
      <span class="urgency-bar" />

      <div class="body">
        <div class="top">
          <div class="top-left">
            <span class="course">
              <CourseDot :color="task.courseColor" :size="7" />
              <span class="course-name">{{ task.courseName }}</span>
            </span>
            <span class="type-chip">{{ task.type }}</span>
            <span v-if="task.suspectedDuplicate" class="tag dup">疑似重复</span>
            <span v-if="isPending" class="tag pending">
              <Icon name="cloud-off" :size="10" />
              待同步
            </span>
          </div>
          <span class="confirm">
            <Icon name="users" :size="11" />
            {{ task.confirmCount }} 人确认
          </span>
        </div>

        <h3 class="title" :class="{ 'title-overdue': activeOverdue }">{{ task.title }}</h3>

        <div class="due-row">
          <span class="due mono" :class="{ 'due-overdue': activeOverdue }">{{ dueText }}</span>
          <span
            class="remaining"
            :style="{
              color: task.myDone ? 'var(--ink-3)' : urgency.color,
              background: task.myDone ? '#f1f3f6' : `${urgency.color}15`,
            }"
          >
            {{ remainingText }}
          </span>
        </div>

        <div class="bottom-row">
          <div class="progress">
            <ProgressBar
              :value="progress"
              :color="task.myDone ? '#B9C1CB' : activeOverdue ? 'var(--overdue)' : 'var(--primary)'"
              :height="4"
            />
            <span class="progress-label">{{ task.doneCount }}/{{ task.memberCount }} 已完成</span>
          </div>

          <button
            class="check"
            :class="{ checked: task.myDone }"
            type="button"
            :disabled="isPending"
            :aria-label="task.myDone ? '撤销完成' : '标记完成'"
            @click.stop="onCheck"
          >
            <Icon v-if="task.myDone" name="check" :size="14" />
            <span v-else class="check-ring" />
          </button>
        </div>
      </div>
    </article>
  </SwipeRow>
</template>

<style scoped>
.task-card {
  position: relative;
  padding: 13px 14px 12px 18px;
  cursor: pointer;
  animation: card-in 0.42s var(--ease-out) both;
  animation-delay: calc(var(--i) * 34ms);
  transition:
    box-shadow 0.2s ease,
    transform 0.2s var(--ease-out),
    opacity 0.2s ease;
}

@media (hover: hover) and (pointer: fine) {
  .task-card:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-lift);
  }
}

.task-card.done {
  background: #fbfcfd;
  filter: grayscale(0.85);
  opacity: 0.64;
  transform: translateY(4px);
}

.task-card.completing {
  animation: card-sink 0.3s ease-in both;
  pointer-events: none;
}

.urgency-bar {
  position: absolute;
  top: 13px;
  bottom: 13px;
  left: 0;
  width: 4px;
  border-radius: 0 4px 4px 0;
  background: var(--urgency);
}

.body {
  min-width: 0;
}

.top {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.top-left {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.course {
  display: inline-flex;
  max-width: 132px;
  align-items: center;
  gap: 5px;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
}

.course-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.type-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 6px;
  background: #f1f3f6;
  color: var(--ink-2);
  font-size: 9.5px;
  font-weight: 500;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 18px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 9px;
  font-weight: 500;
}

.tag.dup {
  background: var(--overdue-soft);
  color: var(--overdue);
}

.tag.pending {
  background: var(--amber-soft);
  color: var(--amber-ink);
}

.confirm {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  color: var(--ink-3);
  font-size: 9.5px;
  white-space: nowrap;
}

.title {
  margin: 8px 0 7px;
  color: var(--ink);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.36;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.title-overdue {
  color: var(--overdue);
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.due-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.due {
  color: var(--ink-2);
  font-size: 13px;
}

.due-overdue {
  color: var(--overdue);
}

.remaining {
  display: inline-flex;
  align-items: center;
  height: 19px;
  padding: 0 7px;
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.bottom-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 11px;
}

.progress {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 5px;
}

.progress-label {
  color: var(--ink-3);
  font-size: 9.5px;
  letter-spacing: 0.01em;
}

.check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 27px;
  flex: none;
  border-radius: 999px;
  background: #fff;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  color: #fff;
  transition:
    background 0.18s ease,
    box-shadow 0.18s ease,
    transform 0.16s var(--ease-spring);
}

.check:hover {
  box-shadow: inset 0 0 0 1.5px rgba(43, 109, 229, 0.5);
}

.check.checked {
  background: var(--primary);
  box-shadow: 0 4px 10px rgba(43, 109, 229, 0.24);
}

.check:active {
  transform: scale(0.9);
}

.check:disabled {
  cursor: default;
  opacity: 0.45;
}

.check-ring {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  border: 1.5px dashed rgba(23, 32, 43, 0.22);
}

.swipe-action {
  display: flex;
  width: 52px;
  height: 52px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border-radius: 15px;
  color: #fff;
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  transition: transform 0.16s var(--ease-out);
}

.swipe-action:active {
  transform: scale(0.94);
}

.swipe-action.complete {
  background: var(--calm);
}

.swipe-action.snooze {
  background: var(--near);
}

.swipe-action.report {
  background: #dde2e9;
  color: var(--ink-2);
}
</style>
