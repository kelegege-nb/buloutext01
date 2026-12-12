<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { parseTask, type ParseResult } from '@bulou/shared';
import type { TaskDto, TaskPayload } from '@/api/types';
import AppShell from '@/components/AppShell.vue';
import StatStrip from '@/components/StatStrip.vue';
import TaskCard from '@/components/TaskCard.vue';
import EmptyState from '@/components/EmptyState.vue';
import ComposerBar from '@/components/ComposerBar.vue';
import ParseSheet from '@/components/ParseSheet.vue';
import ReportSheet from '@/components/ReportSheet.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import Icon from '@/components/Icon.vue';
import MemberAvatar from '@/components/MemberAvatar.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { useNow } from '@/composables/useNow';
import { isoWeekNumber } from '@/utils/date';
import { getTaskStats, splitTasks } from '@/utils/tasks';
import { recognizeImage } from '@/utils/ocr';
import { runReminderCheck } from '@/utils/notifications';

const app = useAppStore();
const ui = useUiStore();
const router = useRouter();

const now = useNow(30_000);
const nowDate = computed(() => new Date(now.value));
const stats = computed(() => getTaskStats(app.allTasks, nowDate.value));
const split = computed(() => splitTasks(app.allTasks, nowDate.value));
const weekLabel = computed(() => `第 ${isoWeekNumber(nowDate.value)} 周`);

const draft = ref('');
const composerError = ref('');
const parseOpen = ref(false);
const parseResult = ref<ParseResult | null>(null);
const parseRaw = ref('');
const submitting = ref(false);
const refreshing = ref(false);
const farOpen = ref(false);
const doneOpen = ref(false);

const reportTarget = ref<TaskDto | null>(null);

const ocrOpen = ref(false);
const ocrPreview = ref('');
const ocrBusy = ref(false);
const ocrText = ref('');
const ocrError = ref('');
let ocrToken = 0;

watch(draft, () => {
  if (composerError.value) composerError.value = '';
});

watch(
  () => app.identity,
  (identity) => {
    if (!identity) void router.replace('/join');
  },
);

onMounted(() => {
  if (ui.online) {
    void app.fetchBootstrap(true).catch(() => {
      // 保留缓存
    });
    void app.syncPending();
  }
});

function parseSentence(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;

  composerError.value = '';
  const result = parseTask(trimmed, { now: new Date(), courses: app.courses });
  if (result.status === 'reject') {
    composerError.value = result.message ?? '没看懂，换个说法试试';
    return;
  }

  parseRaw.value = trimmed;
  parseResult.value = result;
  parseOpen.value = true;
}

function handleSubmit(): void {
  parseSentence(draft.value);
}

function onTry(text: string): void {
  draft.value = text;
  parseSentence(text);
}

async function handleParseConfirm(payload: TaskPayload): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;

  try {
    const outcome = await app.submitTask(payload);

    if (outcome.queued) {
      ui.toast('已存到本机，联网后自动同步', 'info');
    } else if (outcome.ignored) {
      // 十分钟内提交同一句话：按规格直接忽略，不弹提示
    } else if (outcome.merged && outcome.task) {
      ui.toast(
        `已合并到「${outcome.task.title}」，现在 ${outcome.task.confirmCount} 人确认`,
        'success',
      );
    } else {
      ui.toast('已加上', 'success');
    }

    parseOpen.value = false;
    parseResult.value = null;
    parseRaw.value = '';
    draft.value = '';
    composerError.value = '';
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '没加上，稍后再试', 'error');
  } finally {
    submitting.value = false;
  }
}

function handleOpen(task: TaskDto): void {
  void router.push(`/task/${encodeURIComponent(task.id)}`);
}

async function handleToggle(task: TaskDto, done: boolean): Promise<void> {
  if (task.pending) {
    ui.toast('这条还在等待同步', 'info');
    return;
  }
  try {
    await app.toggleDone(task.id, done);
    if (done) ui.toast('已完成，班级进度 +1', 'success', 1700);
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '状态没同步上', 'error');
  }
}

function handleSnooze(task: TaskDto): void {
  ui.snooze(task.id);
}

function handleReport(task: TaskDto): void {
  reportTarget.value = task;
}

async function submitReport(reason: string): Promise<void> {
  if (!reportTarget.value) return;
  try {
    await app.reportTask(reportTarget.value.id, reason);
    ui.toast('已告诉创建者', 'success');
    reportTarget.value = null;
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '举报没发出去', 'error');
  }
}

async function refresh(): Promise<void> {
  if (refreshing.value) return;
  if (!ui.online) {
    ui.toast('当前离线，先看看本机缓存', 'info');
    return;
  }
  refreshing.value = true;
  try {
    await app.fetchBootstrap(true);
    await app.syncPending();
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '刷新失败', 'error');
  } finally {
    refreshing.value = false;
  }
}

async function onBell(): Promise<void> {
  if (ui.notificationPermission === 'granted') {
    ui.toast('提醒已开启 · 页面保持打开时最可靠');
    return;
  }
  if (ui.notificationPermission === 'denied') {
    ui.toast('通知被浏览器拦截了，去设置里打开', 'error');
    return;
  }
  const granted = await ui.enableNotifications();
  if (granted) runReminderCheck();
}

function handleCamera(file: File): void {
  const token = (ocrToken += 1);
  if (ocrPreview.value) URL.revokeObjectURL(ocrPreview.value);
  ocrPreview.value = URL.createObjectURL(file);
  ocrOpen.value = true;
  ocrBusy.value = true;
  ocrText.value = '';
  ocrError.value = '';

  void (async () => {
    try {
      const text = await recognizeImage(file);
      if (token !== ocrToken) return;
      ocrText.value = text.replace(/[ \t]+\n/g, '\n').trim();
      if (!ocrText.value) {
        ocrError.value = '没认出文字，换张清楚点的，或者直接打字';
      }
    } catch {
      if (token === ocrToken) {
        ocrError.value = '本地 OCR 没跑起来，直接打字更快';
      }
    } finally {
      if (token === ocrToken) ocrBusy.value = false;
    }
  })();
}

function closeOcr(): void {
  ocrToken += 1;
  ocrOpen.value = false;
  ocrBusy.value = false;
  if (ocrPreview.value) {
    URL.revokeObjectURL(ocrPreview.value);
    ocrPreview.value = '';
  }
}

function useOcrText(): void {
  const text = ocrText.value.trim();
  if (!text) return;
  closeOcr();
  draft.value = text;
  parseSentence(text);
}

const bellIcon = computed(() =>
  ui.notificationPermission === 'granted' ? 'bell' : 'bell-off',
);
</script>

<template>
  <div class="page-root board-page">
    <AppShell>
      <template #header>
        <header class="board-head">
          <div class="head-main">
            <div class="class-copy">
              <p class="kicker mono">
                {{ weekLabel }}
                <span class="dot" />
                {{ app.classInfo?.school }}
              </p>
              <h1 class="class-title">{{ app.classInfo?.name }}</h1>
            </div>

            <div class="head-actions">
              <button class="icon-btn" type="button" aria-label="提醒设置" @click="onBell">
                <Icon :name="bellIcon" :size="19" />
              </button>
              <button
                class="icon-btn"
                :class="{ spinning: refreshing }"
                type="button"
                aria-label="刷新看板"
                @click="refresh"
              >
                <Icon name="refresh" :size="18" />
              </button>
            </div>
          </div>

          <div class="identity">
            <MemberAvatar
              :name="app.me?.nickname ?? ''"
              :seed="app.me?.avatarSeed"
              :size="20"
            />
            <span class="nickname">{{ app.me?.nickname }}</span>
            <span v-if="app.isCreator" class="creator">创建者</span>
            <span class="members">
              <Icon name="users" :size="11" />
              {{ app.memberCount }} 人
            </span>
          </div>
        </header>
      </template>

      <StatStrip
        :week="stats.week"
        :today="stats.today"
        :overdue="stats.overdue"
        :week-label="weekLabel"
        :class-name="app.classInfo?.name ?? ''"
      />

      <div v-if="!app.courses.length" class="setup-hint">
        <Icon name="book" :size="15" />
        <span>课表还空着，先加一门课，录入才能自动匹配。</span>
        <RouterLink to="/timetable" class="setup-link">去课表</RouterLink>
      </div>

      <div class="list-head">
        <h2 class="list-title">按紧急度排</h2>
        <span class="list-meta mono">{{ split.soon.length }} 件 · 两周内</span>
      </div>

      <div v-if="split.soon.length" class="task-list">
        <TaskCard
          v-for="(task, index) in split.soon"
          :key="task.id"
          :task="task"
          :now="now"
          :index="index"
          @open="handleOpen(task)"
          @toggle="handleToggle(task, $event)"
          @snooze="handleSnooze(task)"
          @report="handleReport(task)"
        />
      </div>

      <EmptyState
        v-else-if="split.far.length || split.done.length"
        variant="clear"
      />
      <EmptyState v-else @try="onTry" />

      <section v-if="split.far.length" class="fold">
        <button class="fold-head" type="button" @click="farOpen = !farOpen">
          <span class="fold-left">
            <Icon name="archive" :size="15" />
            <span>更远</span>
            <span class="fold-count mono">{{ split.far.length }}</span>
          </span>
          <Icon name="chevron-down" :size="16" class="chev" :class="{ open: farOpen }" />
        </button>

        <Transition name="fold">
          <div v-if="farOpen" class="task-list fold-list">
            <TaskCard
              v-for="(task, index) in split.far"
              :key="task.id"
              :task="task"
              :now="now"
              :index="split.soon.length + index"
              @open="handleOpen(task)"
              @toggle="handleToggle(task, $event)"
              @snooze="handleSnooze(task)"
              @report="handleReport(task)"
            />
          </div>
        </Transition>
      </section>

      <section v-if="split.done.length" class="fold">
        <button class="fold-head" type="button" @click="doneOpen = !doneOpen">
          <span class="fold-left">
            <Icon name="check-circle" :size="15" />
            <span>已完成</span>
            <span class="fold-count mono">{{ split.done.length }}</span>
          </span>
          <Icon name="chevron-down" :size="16" class="chev" :class="{ open: doneOpen }" />
        </button>

        <Transition name="fold">
          <div v-if="doneOpen" class="task-list fold-list done-list">
            <TaskCard
              v-for="(task, index) in split.done"
              :key="task.id"
              :task="task"
              :now="now"
              :index="split.soon.length + split.far.length + index"
              @open="handleOpen(task)"
              @toggle="handleToggle(task, $event)"
              @snooze="handleSnooze(task)"
              @report="handleReport(task)"
            />
          </div>
        </Transition>
      </section>

      <p
        v-if="split.soon.length || split.far.length || split.done.length"
        class="swipe-hint"
      >
        拖动卡片可以完成、稍后提醒或举报
      </p>

      <template #dock>
        <Transition name="toast">
          <div v-if="composerError" class="dock-error" @click="composerError = ''">
            <Icon name="alert" :size="14" />
            <span>{{ composerError }}</span>
            <Icon name="x" :size="13" class="close" />
          </div>
        </Transition>

        <ComposerBar
          v-model="draft"
          @submit="handleSubmit"
          @camera="handleCamera"
        />
      </template>
    </AppShell>

    <ParseSheet
      :open="parseOpen"
      :result="parseResult"
      :courses="app.courses"
      :raw-text="parseRaw"
      :busy="submitting"
      @close="parseOpen = false"
      @confirm="handleParseConfirm"
    />

    <ReportSheet
      :open="Boolean(reportTarget)"
      :task-title="reportTarget?.title"
      @close="reportTarget = null"
      @submit="submitReport"
    />

    <BottomSheet
      :open="ocrOpen"
      title="拍照识别"
      subtitle="本地识别 · 断网也能用"
      @close="closeOcr"
    >
      <div v-if="ocrPreview" class="ocr-preview">
        <img :src="ocrPreview" alt="拍照内容" />
      </div>

      <div v-if="ocrBusy" class="ocr-status">
        <Icon name="loader" :size="16" class="spin" />
        正在识别…第一次会慢一点
      </div>

      <p v-if="ocrError" class="ocr-error">{{ ocrError }}</p>

      <textarea
        v-model="ocrText"
        class="field-input ocr-text"
        rows="4"
        :disabled="ocrBusy"
        placeholder="识别出的文字会出现在这里，可以直接改"
      />

      <template #footer>
        <button class="btn-ghost" type="button" @click="closeOcr">取消</button>
        <button
          class="btn-primary grow"
          type="button"
          :disabled="ocrBusy || !ocrText.trim()"
          @click="useOcrText"
        >
          用它解析
        </button>
      </template>
    </BottomSheet>
  </div>
</template>

<style scoped>
.board-head {
  padding-bottom: 4px;
}

.head-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.class-copy {
  min-width: 0;
}

.kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 4px;
  color: var(--ink-3);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.1em;
}

.dot {
  width: 3px;
  height: 3px;
  border-radius: 999px;
  background: var(--ink-3);
  opacity: 0.5;
}

.class-title {
  margin: 0;
  color: var(--ink);
  font-size: 23px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.head-actions {
  display: flex;
  flex: none;
  gap: 0;
  margin-top: -2px;
}

.spinning {
  animation: spin 0.9s linear infinite;
}

.identity {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 7px;
  color: var(--ink-3);
  font-size: 10.5px;
}

.nickname {
  color: var(--ink-2);
  font-weight: 500;
}

.creator {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 8.5px;
  font-weight: 600;
}

.members {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 9.5px;
}

.setup-hint {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 12px;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--primary-soft);
  color: var(--primary-ink);
  font-size: 11px;
  line-height: 1.45;
}

.setup-link {
  margin-left: auto;
  flex: none;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.list-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 20px 2px 10px;
}

.list-title {
  margin: 0;
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.list-meta {
  color: var(--ink-3);
  font-size: 9px;
  letter-spacing: 0.03em;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.fold {
  margin-top: 16px;
}

.fold-head {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  padding: 10px 3px;
  color: var(--ink-2);
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.fold-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.fold-count {
  display: inline-flex;
  align-items: center;
  height: 17px;
  padding: 0 6px;
  border-radius: 5px;
  background: #eceff3;
  color: var(--ink-3);
  font-size: 9px;
  font-weight: 500;
}

.chev {
  color: var(--ink-3);
  transition: transform 0.2s var(--ease-out);
}

.chev.open {
  transform: rotate(180deg);
}

.fold-list {
  margin-top: 4px;
}

.done-list {
  opacity: 0.98;
}

.swipe-hint {
  margin: 20px 0 2px;
  color: var(--ink-3);
  font-size: 9.5px;
  letter-spacing: 0.03em;
  text-align: center;
}

.dock-error {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 12px 7px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--critical-soft);
  color: var(--critical);
  font-size: 11.5px;
  line-height: 1.45;
  cursor: pointer;
}

.dock-error .close {
  margin-left: auto;
  flex: none;
  opacity: 0.7;
}

.ocr-text {
  width: 100%;
}

.ocr-preview {
  margin-bottom: 12px;
  overflow: hidden;
  border-radius: 13px;
  background: #f2f4f7;
}

.ocr-preview img {
  display: block;
  width: 100%;
  max-height: 190px;
  object-fit: contain;
}

.ocr-status {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
  color: var(--ink-2);
  font-size: 11.5px;
}

.ocr-error {
  margin: 0 0 10px;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--amber-soft);
  color: var(--amber-ink);
  font-size: 11px;
  line-height: 1.5;
}

.spin {
  animation: spin 1s linear infinite;
}

.fold-enter-active,
.fold-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s var(--ease-out);
}

.fold-enter-from,
.fold-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s var(--ease-out);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (max-width: 360px) {
  .class-title {
    font-size: 21px;
  }
}
</style>
