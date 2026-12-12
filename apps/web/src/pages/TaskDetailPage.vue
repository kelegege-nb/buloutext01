<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { getUrgency } from '@bulou/shared';
import type { TaskPayload } from '@/api/types';
import AppShell from '@/components/AppShell.vue';
import PageHeader from '@/components/PageHeader.vue';
import Icon from '@/components/Icon.vue';
import MemberAvatar from '@/components/MemberAvatar.vue';
import CourseDot from '@/components/CourseDot.vue';
import ProgressBar from '@/components/ProgressBar.vue';
import TaskForm from '@/components/TaskForm.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import ReportSheet from '@/components/ReportSheet.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { useNow } from '@/composables/useNow';
import {
  countdownParts,
  dayDiff,
  formatClock,
  formatDue,
  formatMonthDay,
  pad,
  weekdayCn,
} from '@/utils/date';
import { taskProgress } from '@/utils/tasks';

const route = useRoute();
const router = useRouter();
const app = useAppStore();
const ui = useUiStore();
const now = useNow(1000);

const taskId = String(route.params.id ?? '');
const task = computed(() => app.taskById(taskId));
const loading = ref(!task.value);
const loadError = ref('');
const noteEditing = ref(false);
const noteDraft = ref('');
const editOpen = ref(false);
const deleteOpen = ref(false);
const reportOpen = ref(false);
const removing = ref(false);

const nowDate = computed(() => new Date(now.value));
const urgency = computed(() =>
  task.value ? getUrgency(task.value.dueAt, nowDate.value) : null,
);
const parts = computed(() =>
  task.value ? countdownParts(task.value.dueAt, nowDate.value) : null,
);
const progress = computed(() => (task.value ? taskProgress(task.value) : 0));
const dueDetailed = computed(() => {
  if (!task.value) return '';
  const date = new Date(task.value.dueAt);
  return `${formatMonthDay(date)} ${weekdayCn(date)} ${formatClock(date)}`;
});
const dueRelative = computed(() => {
  if (!task.value) return '';
  const date = new Date(task.value.dueAt);
  if (Math.abs(dayDiff(date, nowDate.value)) > 2) return '';
  return formatDue(date, nowDate.value);
});
const canEdit = computed(
  () =>
    Boolean(
      task.value &&
        !task.value.pending &&
        app.me &&
        (app.isCreator || task.value.createdBy === app.me.id),
    ),
);
const canDelete = computed(() => app.isCreator && Boolean(task.value) && !task.value?.pending);

const confirmers = computed(() => {
  const map = new Map<string, { id: string; nickname: string; avatarSeed: string }>();
  for (const confirm of task.value?.confirms ?? []) {
    if (!map.has(confirm.memberId)) {
      map.set(confirm.memberId, {
        id: confirm.memberId,
        nickname: confirm.nickname,
        avatarSeed: confirm.avatarSeed,
      });
    }
  }
  return [...map.values()];
});

const rawItems = computed(() => {
  if (!task.value) return [];
  if (task.value.confirms.length) return task.value.confirms;
  return task.value.rawTexts.map((rawText, index) => ({
    id: `raw-${index}`,
    memberId: task.value?.createdBy ?? '',
    nickname: task.value?.createdByNickname ?? '本条录入',
    avatarSeed: app.me?.avatarSeed ?? '0',
    rawText,
    createdAt: task.value?.createdAt ?? new Date().toISOString(),
  }));
});

const heroStyle = computed(() => ({
  background: `linear-gradient(180deg, ${urgency.value?.color ?? '#2B6DE5'}0f, #fff 62%)`,
}));

const editInitial = computed<Partial<TaskPayload>>(() => {
  if (!task.value) return {};
  return {
    courseId: task.value.courseId,
    title: task.value.title,
    type: task.value.type,
    dueAt: task.value.dueAt,
    submitMethod: task.value.submitMethod === 'offline' ? 'offline' : 'online',
    submitLocation: task.value.submitLocation,
    note: task.value.note,
  };
});

function formatMoment(value: string): string {
  const date = new Date(value);
  return `${formatMonthDay(date)} ${formatClock(date)}`;
}

onMounted(async () => {
  if (task.value) {
    loading.value = false;
    return;
  }

  if (taskId.startsWith('pending:')) {
    loadError.value = '这条本地记录不在了';
    loading.value = false;
    return;
  }

  if (!ui.online) {
    loadError.value = '这条任务需要联网才能打开';
    loading.value = false;
    return;
  }

  try {
    await app.fetchTask(taskId);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '没找到这条任务';
  } finally {
    loading.value = false;
  }
});

async function toggleDone(): Promise<void> {
  if (!task.value || task.value.pending) return;
  try {
    const next = !task.value.myDone;
    await app.toggleDone(task.value.id, next);
    if (next) ui.toast('已完成', 'success', 1600);
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '状态没同步上', 'error');
  }
}

function snooze(): void {
  if (task.value) ui.snooze(task.value.id);
}

function startNoteEdit(): void {
  if (!task.value || task.value.pending) return;
  noteDraft.value = (task.value.note ?? '').replace(/^[^：\n]{1,12}：/, '').trim();
  noteEditing.value = true;
}

async function saveNote(): Promise<void> {
  if (!task.value) return;
  try {
    await app.updateTask(task.value.id, { note: noteDraft.value });
    noteEditing.value = false;
    ui.toast('备注已更新', 'success');
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '备注没保存上', 'error');
  }
}

async function submitEdit(payload: TaskPayload): Promise<void> {
  if (!task.value) return;
  try {
    await app.updateTask(task.value.id, {
      courseId: payload.courseId,
      title: payload.title,
      type: payload.type,
      dueAt: payload.dueAt,
      submitMethod: payload.submitMethod,
      submitLocation: payload.submitLocation,
      note: payload.note,
    });
    editOpen.value = false;
    ui.toast('任务已更新', 'success');
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '没保存上', 'error');
  }
}

async function confirmDelete(): Promise<void> {
  if (!task.value) return;
  removing.value = true;
  try {
    await app.deleteTask(task.value.id);
    deleteOpen.value = false;
    ui.toast('任务已删除，操作已记录', 'success');
    await router.replace('/board');
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '删除失败', 'error');
  } finally {
    removing.value = false;
  }
}

async function submitReport(reason: string): Promise<void> {
  if (!task.value) return;
  try {
    await app.reportTask(task.value.id, reason);
    reportOpen.value = false;
    ui.toast('已告诉创建者', 'success');
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '举报没发出去', 'error');
  }
}

function removeLocal(): void {
  if (!task.value?.localId) return;
  app.removePending(task.value.localId);
  ui.toast('本地记录已删除');
  void router.replace('/board');
}
</script>

<template>
  <div class="page-root detail-page">
    <AppShell :show-nav="false">
      <template #header>
        <PageHeader title="任务详情" subtitle="TASK" back>
          <template #right>
            <button
              v-if="canEdit"
              class="icon-btn"
              type="button"
              aria-label="编辑任务"
              @click="editOpen = true"
            >
              <Icon name="edit" :size="18" />
            </button>
          </template>
        </PageHeader>
      </template>

      <div v-if="loading" class="detail-skeleton card">
        <span class="line w40" />
        <span class="line w80 tall" />
        <span class="line w60" />
        <span class="line w30" />
      </div>

      <div v-else-if="!task" class="not-found card">
        <Icon name="alert" :size="26" />
        <h2>这条任务不在了</h2>
        <p>{{ loadError || '可能已经被创建者删除。' }}</p>
        <button class="btn-ghost" type="button" @click="router.replace('/board')">
          回看板
        </button>
      </div>

      <template v-else-if="urgency && parts">
        <div v-if="task.pending" class="pending-banner">
          <Icon name="cloud-off" :size="15" />
          这条任务还在本机，联网后会自动同步。
        </div>

        <section class="hero card" :style="heroStyle">
          <div class="hero-top">
            <span class="course">
              <CourseDot :color="task.courseColor" :size="8" />
              <span>{{ task.courseName }}</span>
            </span>
            <span class="type-chip">{{ task.type }}</span>
            <span v-if="task.suspectedDuplicate" class="tag dup">疑似重复</span>
            <span v-if="task.pending" class="tag pending">待同步</span>
          </div>

          <h1 class="detail-title">{{ task.title }}</h1>

          <div class="countdown" :class="{ overdue: urgency.isOverdue }">
            <div class="cd-label">{{ parts.overdue ? '已经逾期' : '距离截止' }}</div>
            <div class="cd-row">
              <template v-if="parts.days > 0">
                <div class="cd-block">
                  <b class="mono">{{ pad(parts.days) }}</b>
                  <i>天</i>
                </div>
                <span class="cd-colon">:</span>
              </template>
              <div class="cd-block">
                <b class="mono">{{ pad(parts.hours) }}</b>
                <i>时</i>
              </div>
              <span class="cd-colon">:</span>
              <div class="cd-block">
                <b class="mono">{{ pad(parts.minutes) }}</b>
                <i>分</i>
              </div>
              <span class="cd-colon">:</span>
              <div class="cd-block">
                <b class="mono">{{ pad(parts.seconds) }}</b>
                <i>秒</i>
              </div>
            </div>
          </div>

          <div class="hero-foot">
            <span
              class="urgency-pill"
              :style="{ color: urgency.color, background: `${urgency.color}16` }"
            >
              {{ urgency.label }}
            </span>
            <span class="due-line">
              {{ dueDetailed }}<template v-if="dueRelative"> · {{ dueRelative }}</template>
            </span>
          </div>
        </section>

        <div class="meta-card card">
          <div class="meta-item">
            <span class="meta-label">任课老师</span>
            <span class="meta-value">{{ task.courseTeacher || '未填' }}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">提交方式</span>
            <span class="meta-value">
              {{ task.submitMethod === 'offline' ? '线下提交' : '线上提交' }}
            </span>
          </div>
          <div v-if="task.submitMethod === 'offline'" class="meta-item">
            <span class="meta-label">地点</span>
            <span class="meta-value">{{ task.submitLocation || '未填' }}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">录入人</span>
            <span class="meta-value">{{ task.createdByNickname }}</span>
          </div>
        </div>

        <section class="progress-card card">
          <div class="progress-head">
            <span>班级进度</span>
            <strong class="mono">{{ task.doneCount }}/{{ task.memberCount }}</strong>
          </div>
          <ProgressBar
            :value="progress"
            :color="urgency.isOverdue ? 'var(--overdue)' : 'var(--primary)'"
            :height="6"
          />
          <p class="progress-note">
            {{ Math.round(progress * 100) }}% 已完成 · 不公开谁没交
          </p>
        </section>

        <button
          class="done-btn"
          :class="{ checked: task.myDone }"
          type="button"
          :disabled="task.pending"
          @click="toggleDone"
        >
          <Icon :name="task.myDone ? 'check-circle' : 'check'" :size="18" />
          {{ task.pending ? '等待同步' : task.myDone ? '我已完成 · 撤销' : '我已完成' }}
        </button>

        <section class="confirm-card card">
          <div class="card-head">
            <h2>确认与溯源</h2>
            <span class="mono">{{ task.confirmCount }} 人确认</span>
          </div>

          <div v-if="confirmers.length" class="confirmers">
            <span v-for="confirmer in confirmers" :key="confirmer.id" class="confirmer">
              <MemberAvatar
                :name="confirmer.nickname"
                :seed="confirmer.avatarSeed"
                :size="20"
              />
              {{ confirmer.nickname }}
            </span>
          </div>

          <div class="raw-list">
            <div v-for="item in rawItems" :key="item.id" class="raw-item">
              <MemberAvatar :name="item.nickname" :seed="item.avatarSeed" :size="26" />
              <div class="raw-body">
                <div class="raw-head">
                  <strong>{{ item.nickname }}</strong>
                  <span class="mono">{{ formatMoment(item.createdAt) }}</span>
                </div>
                <p class="raw-text">{{ item.rawText }}</p>
              </div>
            </div>
          </div>
        </section>

        <section class="note-card">
          <div class="note-head">
            <span class="note-title"><Icon name="pin" :size="14" /> 全班备注</span>
            <button
              v-if="!task.pending && !noteEditing"
              class="note-edit"
              type="button"
              @click="startNoteEdit"
            >
              {{ task.note ? '改写' : '写一句' }}
            </button>
          </div>

          <template v-if="!noteEditing">
            <p v-if="task.note" class="note-text">{{ task.note }}</p>
            <p v-else class="note-empty">
              还没有备注。老师说“延到周五”，写在这里，全班都能看到。
            </p>
          </template>

          <template v-else>
            <textarea
              v-model="noteDraft"
              class="note-input"
              rows="3"
              maxlength="200"
              placeholder="例如：老师说可以延到周五"
            />
            <div class="note-actions">
              <button class="btn-ghost small" type="button" @click="noteEditing = false">
                取消
              </button>
              <button class="btn-primary small" type="button" @click="saveNote">保存</button>
            </div>
          </template>

          <p class="note-foot">只保留最后一句话，不做聊天。</p>
        </section>

        <div class="detail-actions">
          <button v-if="!task.pending" class="action-btn" type="button" @click="snooze">
            <Icon name="bell" :size="17" />
            稍后提醒
          </button>
          <button
            v-if="!task.pending"
            class="action-btn"
            type="button"
            @click="reportOpen = true"
          >
            <Icon name="flag" :size="17" />
            举报错误
          </button>
          <button
            v-if="canDelete"
            class="action-btn danger"
            type="button"
            @click="deleteOpen = true"
          >
            <Icon name="trash" :size="17" />
            删除任务
          </button>
          <button
            v-if="task.pending"
            class="action-btn danger"
            type="button"
            @click="removeLocal"
          >
            <Icon name="trash" :size="17" />
            删除本地记录
          </button>
        </div>

        <p class="detail-foot">
          原始录入保留在这里，方便对账。提醒和完成都只影响你自己的视图。
        </p>
      </template>
    </AppShell>

    <BottomSheet
      :open="editOpen"
      title="改一下"
      subtitle="任务详情"
      @close="editOpen = false"
    >
      <TaskForm
        v-if="task"
        :courses="app.courses"
        :initial="editInitial"
        :raw-text="task.rawTexts[0] ?? task.title"
        submit-label="保存修改"
        @submit="submitEdit"
      />
    </BottomSheet>

    <BottomSheet
      :open="deleteOpen"
      title="删除这条任务"
      subtitle="创建者操作"
      @close="deleteOpen = false"
    >
      <p class="delete-warning">
        删除后全班都看不到「{{ task?.title }}」。这条操作会记录你的昵称。
      </p>
      <template #footer>
        <button class="btn-ghost" type="button" @click="deleteOpen = false">取消</button>
        <button
          class="btn-danger grow"
          type="button"
          :disabled="removing"
          @click="confirmDelete"
        >
          {{ removing ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </BottomSheet>

    <ReportSheet
      :open="reportOpen"
      :task-title="task?.title"
      @close="reportOpen = false"
      @submit="submitReport"
    />
  </div>
</template>

<style scoped>
.detail-page {
  background: transparent;
}

.hero {
  margin-top: 4px;
  padding: 17px 17px 15px;
  overflow: hidden;
  animation: fade-up 0.4s var(--ease-out) both;
}

.hero-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.course {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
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

.detail-title {
  margin: 10px 0 14px;
  color: var(--ink);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.34;
  overflow-wrap: anywhere;
}

.countdown {
  margin: 4px 0 12px;
}

.cd-label {
  margin-bottom: 3px;
  color: var(--ink-3);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.1em;
}

.cd-row {
  display: flex;
  align-items: flex-start;
  gap: 4px;
}

.cd-block {
  display: flex;
  min-width: 42px;
  flex-direction: column;
  align-items: center;
}

.cd-block b {
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 40px;
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.cd-block i {
  margin-top: 3px;
  color: var(--ink-3);
  font-size: 9px;
  font-style: normal;
}

.cd-colon {
  padding-top: 5px;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 24px;
  line-height: 1;
}

.countdown.overdue .cd-block b {
  color: var(--overdue);
}

.hero-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.urgency-pill {
  display: inline-flex;
  align-items: center;
  height: 21px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 600;
}

.due-line {
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 10px;
}

.meta-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 12px;
  padding: 14px;
}

.meta-item {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.meta-label {
  color: var(--ink-3);
  font-size: 9px;
  letter-spacing: 0.06em;
}

.meta-value {
  color: var(--ink);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.progress-card {
  margin-top: 12px;
  padding: 14px;
}

.progress-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--ink-3);
  font-size: 11px;
}

.progress-head strong {
  color: var(--ink);
  font-size: 18px;
  font-weight: 600;
}

.progress-note {
  margin: 7px 0 0;
  color: var(--ink-3);
  font-size: 9.5px;
}

.done-btn {
  display: flex;
  width: 100%;
  height: 48px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 12px;
  border-radius: 14px;
  background: var(--primary);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  box-shadow: 0 8px 20px rgba(43, 109, 229, 0.22);
  transition:
    background 0.2s ease,
    color 0.2s ease,
    transform 0.16s var(--ease-out);
}

.done-btn:active {
  transform: scale(0.985);
}

.done-btn.checked {
  background: var(--calm-soft);
  color: var(--calm);
  box-shadow: inset 0 0 0 1px rgba(76, 175, 125, 0.22);
}

.done-btn:disabled {
  cursor: default;
  opacity: 0.6;
}

.confirm-card {
  margin-top: 12px;
  padding: 14px;
}

.card-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.card-head h2 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
}

.card-head span {
  color: var(--ink-3);
  font-size: 9.5px;
}

.confirmers {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.confirmer {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px 3px 4px;
  border-radius: 999px;
  background: #f5f7fa;
  color: var(--ink-2);
  font-size: 10.5px;
}

.raw-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 15px;
}

.raw-item {
  display: flex;
  gap: 9px;
}

.raw-body {
  min-width: 0;
  flex: 1;
}

.raw-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.raw-head strong {
  color: var(--ink-2);
  font-size: 10.5px;
  font-weight: 600;
}

.raw-head span {
  color: var(--ink-3);
  font-size: 8.5px;
  white-space: nowrap;
}

.raw-text {
  margin: 4px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: #f7f8fa;
  color: var(--ink-2);
  font-size: 11.5px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}

.note-card {
  margin-top: 12px;
  padding: 15px;
  border-radius: 16px;
  background: linear-gradient(180deg, #fffdf6, #fffaf0);
  box-shadow: 0 2px 8px rgba(138, 90, 0, 0.06);
}

.note-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.note-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #7a5a2a;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.note-edit {
  color: #9a7a45;
  font-size: 10.5px;
  text-decoration: underline;
  text-decoration-style: dashed;
  text-underline-offset: 3px;
}

.note-text {
  margin: 10px 0 0;
  color: #5c4a2a;
  font-size: 13px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.note-empty {
  margin: 10px 0 0;
  color: #a08a63;
  font-size: 11.5px;
  line-height: 1.6;
}

.note-input {
  width: 100%;
  min-height: 74px;
  margin-top: 9px;
  padding: 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.85);
  color: var(--ink);
  font-size: 12.5px;
  line-height: 1.6;
  resize: vertical;
}

.note-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.note-actions .small {
  height: 36px;
  padding: 0 13px;
  font-size: 12px;
}

.note-foot {
  margin: 11px 0 0;
  color: #b09a74;
  font-size: 9px;
}

.detail-actions {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}

.action-btn {
  display: flex;
  height: 42px;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-card);
  color: var(--ink-2);
  font-size: 11.5px;
  font-weight: 500;
  transition:
    transform 0.16s var(--ease-out),
    box-shadow 0.18s ease;
}

.action-btn:hover {
  box-shadow: var(--shadow-lift);
}

.action-btn:active {
  transform: scale(0.985);
}

.action-btn.danger {
  color: var(--critical);
}

.detail-foot {
  margin: 18px 0 4px;
  color: var(--ink-3);
  font-size: 9px;
  line-height: 1.6;
  text-align: center;
}

.pending-banner {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 4px;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--amber-soft);
  color: var(--amber-ink);
  font-size: 11px;
  line-height: 1.45;
}

.not-found {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 10px;
  padding: 28px 20px;
  text-align: center;
  color: var(--ink-3);
}

.not-found h2 {
  margin: 10px 0 5px;
  color: var(--ink);
  font-size: 16px;
}

.not-found p {
  margin: 0 0 16px;
  font-size: 11.5px;
}

.detail-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
  padding: 18px;
}

.line {
  display: block;
  height: 12px;
  border-radius: 6px;
  background: #eef1f5;
  animation: pulse-soft 1.6s ease-in-out infinite;
}

.line.tall {
  height: 38px;
}

.w30 {
  width: 30%;
}

.w40 {
  width: 40%;
}

.w60 {
  width: 60%;
}

.w80 {
  width: 80%;
}

.delete-warning {
  margin: 0;
  padding: 11px 13px;
  border-radius: 11px;
  background: var(--critical-soft);
  color: #8f2f33;
  font-size: 12px;
  line-height: 1.6;
}

.grow {
  flex: 1;
}
</style>
