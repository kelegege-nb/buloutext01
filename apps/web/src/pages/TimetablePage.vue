<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { CourseDto, CourseInput, TaskPayload } from '@/api/types';
import AppShell from '@/components/AppShell.vue';
import PageHeader from '@/components/PageHeader.vue';
import Icon from '@/components/Icon.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import TaskForm from '@/components/TaskForm.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { useNow } from '@/composables/useNow';
import { addDays, isoWeekNumber, nextCourseDate, startOfWeek } from '@/utils/date';

const app = useAppStore();
const ui = useUiStore();
const now = useNow(60_000);

const weekStart = computed(() => startOfWeek(new Date(now.value)));
const weekLabel = computed(() => {
  const start = weekStart.value;
  const end = addDays(start, 6);
  return `第 ${isoWeekNumber(start)} 周 · ${start.getMonth() + 1}.${start.getDate()} — ${
    end.getMonth() + 1
  }.${end.getDate()}`;
});

const dayNames = ['一', '二', '三', '四', '五', '六', '日'];

const weekDays = computed(() => {
  const today = new Date(now.value);
  return dayNames.map((name, index) => {
    const date = addDays(weekStart.value, index);
    const courses = app.courses
      .filter((course) => course.weekday === index + 1)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    return {
      name,
      date: date.getDate(),
      isToday:
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate(),
      courses,
    };
  });
});

const addTaskOpen = ref(false);
const selectedCourse = ref<CourseDto | null>(null);

const addCourseOpen = ref(false);
const importOpen = ref(false);

const courseName = ref('');
const courseTeacher = ref('');
const courseLocation = ref('');
const courseWeekday = ref(1);
const courseStart = ref('08:00');
const courseEnd = ref('09:40');
const courseError = ref('');
const savingCourse = ref(false);

const tsv = ref('');
const importErrors = ref<string[]>([]);
const importing = ref(false);

const parsedRows = computed(() => parseTsv(tsv.value));

const taskInitial = computed<Partial<TaskPayload> | undefined>(() => {
  const course = selectedCourse.value;
  if (!course) return undefined;
  return {
    courseId: course.id,
    title: `${course.name}作业`,
    type: '作业',
    dueAt: nextCourseDate(course.weekday, new Date(now.value)).toISOString(),
    submitMethod: 'online',
    submitLocation: null,
    note: null,
  };
});

function openAddTask(course: CourseDto): void {
  selectedCourse.value = course;
  addTaskOpen.value = true;
}

async function submitTask(payload: TaskPayload): Promise<void> {
  try {
    const outcome = await app.submitTask(payload);
    if (outcome.queued) ui.toast('已存到本机，联网后自动同步', 'info');
    else if (outcome.ignored) {
      // 忽略重复，不提示
    } else if (outcome.merged && outcome.task) {
      ui.toast(`已合并到「${outcome.task.title}」`, 'success');
    } else {
      ui.toast('已加上', 'success');
    }
    addTaskOpen.value = false;
    selectedCourse.value = null;
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '没加上，稍后再试', 'error');
  }
}

function openAddCourse(): void {
  courseName.value = '';
  courseTeacher.value = '';
  courseLocation.value = '';
  courseWeekday.value = 1;
  courseStart.value = '08:00';
  courseEnd.value = '09:40';
  courseError.value = '';
  addCourseOpen.value = true;
}

async function submitCourse(): Promise<void> {
  courseError.value = '';
  if (!courseName.value.trim()) {
    courseError.value = '写一下课程名';
    return;
  }
  if (!/^\d{2}:\d{2}$/.test(courseStart.value) || !/^\d{2}:\d{2}$/.test(courseEnd.value)) {
    courseError.value = '时间格式不对';
    return;
  }
  if (courseStart.value >= courseEnd.value) {
    courseError.value = '下课时间要晚于上课时间';
    return;
  }

  savingCourse.value = true;
  try {
    await app.addCourse({
      name: courseName.value.trim(),
      teacher: courseTeacher.value.trim(),
      location: courseLocation.value.trim(),
      weekday: courseWeekday.value,
      startTime: courseStart.value,
      endTime: courseEnd.value,
      weeks: [],
    });
    ui.toast('课程已加进课表', 'success');
    addCourseOpen.value = false;
  } catch (error) {
    courseError.value = error instanceof Error ? error.message : '没加进去';
  } finally {
    savingCourse.value = false;
  }
}

function parseWeekday(value: string): number | null {
  const text = value.trim();
  const map: Record<string, number> = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    日: 7,
    天: 7,
  };
  const match = /^(?:周|星期|礼拜)?([一二三四五六日天1-7])$/.exec(text);
  if (match) {
    const raw = match[1];
    return /^\d$/.test(raw) ? Number(raw) : map[raw] ?? null;
  }
  return null;
}

function normalizeTime(value: string): string | null {
  const match = /^(\d{1,2})(?:[:：点时](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseTsv(text: string): { rows: CourseInput[]; errors: string[] } {
  if (!text.trim()) return { rows: [], errors: [] };

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows: CourseInput[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    if (index === 0 && /课程|老师|教室|星期/.test(line)) return;
    const cols = line.split('\t').map((col) => col.trim());
    if (cols.length < 6) {
      errors.push(`第 ${index + 1} 行少于 6 列`);
      return;
    }
    const [name, teacher, location, weekdayRaw, startRaw, endRaw] = cols;
    const weekday = parseWeekday(weekdayRaw);
    const startTime = normalizeTime(startRaw);
    const endTime = normalizeTime(endRaw);
    if (!name) {
      errors.push(`第 ${index + 1} 行缺少课程名`);
      return;
    }
    if (!weekday) {
      errors.push(`第 ${index + 1} 行星期看不懂`);
      return;
    }
    if (!startTime || !endTime) {
      errors.push(`第 ${index + 1} 行时间看不懂`);
      return;
    }
    rows.push({ name, teacher, location, weekday, startTime, endTime, weeks: [] });
  });

  return { rows, errors };
}

function fillExample(): void {
  tsv.value = [
    '课程名\t老师\t教室\t星期\t开始\t结束',
    '离散数学\t陆老师\tA201\t周一\t08:00\t09:40',
    '大学语文\t许老师\tC203\t周三\t14:00\t15:40',
  ].join('\n');
}

async function submitImport(): Promise<void> {
  importErrors.value = parsedRows.value.errors;
  if (!parsedRows.value.rows.length) {
    if (!importErrors.value.length) importErrors.value = ['没有可导入的行'];
    return;
  }

  importing.value = true;
  try {
    const result = await app.importCourses(parsedRows.value.rows);
    ui.toast(`导入 ${result.created} 门，跳过 ${result.skipped} 行`, 'success');
    importOpen.value = false;
    tsv.value = '';
    importErrors.value = [];
  } catch (error) {
    importErrors.value = [
      error instanceof Error ? error.message : '导入失败，检查一下列顺序',
    ];
  } finally {
    importing.value = false;
  }
}

onMounted(() => {
  if (!app.bootstrapped && ui.online) {
    void app.fetchBootstrap(true).catch(() => {});
  }
});
</script>

<template>
  <div class="page-root timetable-page">
    <AppShell>
      <template #header>
        <PageHeader title="课表" :subtitle="weekLabel">
          <template #right>
            <button class="icon-btn" type="button" aria-label="粘贴导入" @click="importOpen = true">
              <Icon name="list" :size="19" />
            </button>
            <button class="icon-btn" type="button" aria-label="添加课程" @click="openAddCourse">
              <Icon name="plus" :size="19" />
            </button>
          </template>
        </PageHeader>
      </template>

      <div class="week-card card">
        <div
          v-for="(day, index) in weekDays"
          :key="index"
          class="day-col"
          :class="{ today: day.isToday }"
        >
          <div class="day-head">
            <span class="day-name">{{ day.name }}</span>
            <span class="day-date mono">{{ day.date }}</span>
            <span v-if="day.isToday" class="today-dot" />
          </div>

          <div class="day-body">
            <button
              v-for="course in day.courses"
              :key="course.id"
              class="course-cell"
              type="button"
              :style="{ '--course': course.color, background: `${course.color}12` }"
              @click="openAddTask(course)"
            >
              <span class="cell-bar" />
              <span class="c-name">{{ course.name }}</span>
              <span v-if="course.teacher" class="c-meta">{{ course.teacher }}</span>
              <span v-if="course.location" class="c-meta">{{ course.location }}</span>
              <span class="c-time mono">{{ course.startTime }}</span>
            </button>

            <span v-if="!day.courses.length" class="day-empty">—</span>
          </div>
        </div>
      </div>

      <div v-if="!app.courses.length" class="timetable-empty">
        <p class="empty-title">课表还空着</p>
        <p class="empty-sub">从 Excel 复制整块区域粘贴进来，或者手动加一门。</p>
        <div class="empty-actions">
          <button class="btn-primary" type="button" @click="importOpen = true">
            <Icon name="list" :size="16" />
            粘贴导入
          </button>
          <button class="btn-ghost" type="button" @click="openAddCourse">
            <Icon name="plus" :size="16" />
            手动加一门
          </button>
        </div>
      </div>

      <p class="timetable-hint">
        点任意课程格子，就能给这门课加任务。课表也会给一句话录入提供课程词典。
      </p>
    </AppShell>

    <BottomSheet
      :open="addTaskOpen"
      :title="selectedCourse ? `给「${selectedCourse.name}」加任务` : '加任务'"
      subtitle="课程已填好"
      @close="addTaskOpen = false"
    >
      <TaskForm
        v-if="selectedCourse && taskInitial"
        :courses="app.courses"
        :initial="taskInitial"
        :raw-text="`${selectedCourse.name}作业`"
        submit-label="加上"
        @submit="submitTask"
      />
    </BottomSheet>

    <BottomSheet
      :open="addCourseOpen"
      title="手动加一门课"
      subtitle="班级共用一份课表"
      @close="addCourseOpen = false"
    >
      <div class="course-form">
        <label class="field">
          <span class="field-label">课程名</span>
          <input v-model="courseName" class="field-input" maxlength="30" placeholder="例如：离散数学" />
        </label>

        <div class="field-row">
          <label class="field">
            <span class="field-label">老师</span>
            <input v-model="courseTeacher" class="field-input" maxlength="20" placeholder="选填" />
          </label>
          <label class="field">
            <span class="field-label">教室</span>
            <input v-model="courseLocation" class="field-input" maxlength="30" placeholder="选填" />
          </label>
        </div>

        <label class="field">
          <span class="field-label">星期</span>
          <span class="select-wrap">
            <select v-model.number="courseWeekday" class="field-input">
              <option v-for="(name, index) in dayNames" :key="index" :value="index + 1">
                周{{ name }}
              </option>
            </select>
            <Icon name="chevron-down" :size="15" class="select-arrow" />
          </span>
        </label>

        <div class="field-row">
          <label class="field">
            <span class="field-label">开始</span>
            <input v-model="courseStart" class="field-input mono" type="time" />
          </label>
          <label class="field">
            <span class="field-label">结束</span>
            <input v-model="courseEnd" class="field-input mono" type="time" />
          </label>
        </div>

        <p v-if="courseError" class="form-error">{{ courseError }}</p>

        <button class="btn-primary" type="button" :disabled="savingCourse" @click="submitCourse">
          {{ savingCourse ? '保存中…' : '加进课表' }}
        </button>
      </div>
    </BottomSheet>

    <BottomSheet
      :open="importOpen"
      title="从 Excel 粘贴"
      subtitle="整块复制，直接粘贴"
      @close="importOpen = false"
    >
      <div class="import-box">
        <p class="import-hint">
          列顺序：课程名 / 老师 / 教室 / 星期 / 开始 / 结束。第一行表头可以一起粘贴。
        </p>
        <textarea
          v-model="tsv"
          class="field-input import-area"
          rows="8"
          spellcheck="false"
          placeholder="课程名	老师	教室	星期	开始	结束&#10;离散数学	陆老师	A201	周一	08:00	09:40"
        />
        <button class="example-link" type="button" @click="fillExample">填入示例</button>

        <p v-if="parsedRows.rows.length" class="import-count">
          识别到 <strong>{{ parsedRows.rows.length }}</strong> 行可导入
        </p>
        <p v-if="parsedRows.errors.length" class="import-errors">
          {{ parsedRows.errors.slice(0, 3).join('；') }}
          <template v-if="parsedRows.errors.length > 3">…</template>
        </p>
        <p v-if="importErrors.length" class="import-errors">{{ importErrors.join('；') }}</p>
      </div>

      <template #footer>
        <button class="btn-ghost" type="button" @click="importOpen = false">取消</button>
        <button
          class="btn-primary grow"
          type="button"
          :disabled="importing || !parsedRows.rows.length"
          @click="submitImport"
        >
          {{ importing ? '导入中…' : `导入 ${parsedRows.rows.length} 门` }}
        </button>
      </template>
    </BottomSheet>
  </div>
</template>

<style scoped>
.week-card {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  overflow: hidden;
  margin-top: 4px;
  padding: 8px 0 10px;
  animation: card-in 0.42s var(--ease-out) both;
}

.day-col {
  min-width: 0;
  padding: 0 4px;
}

.day-col + .day-col {
  border-left: 1px solid rgba(23, 32, 43, 0.055);
}

.day-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 4px 0 8px;
  color: var(--ink-3);
}

.day-name {
  font-size: 9.5px;
  font-weight: 600;
}

.day-date {
  font-size: 11px;
  font-weight: 500;
}

.today .day-name,
.today .day-date {
  color: var(--primary);
}

.today-dot {
  width: 4px;
  height: 4px;
  margin-top: 1px;
  border-radius: 999px;
  background: var(--primary);
  box-shadow: 0 0 0 3px rgba(43, 109, 229, 0.12);
}

.day-body {
  display: flex;
  min-height: 118px;
  flex-direction: column;
  gap: 6px;
}

.course-cell {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
  padding: 7px 4px 6px;
  overflow: hidden;
  border-radius: 8px;
  color: var(--ink);
  text-align: left;
  transition:
    transform 0.16s var(--ease-out),
    box-shadow 0.16s ease;
}

.course-cell:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(23, 32, 43, 0.1);
}

.cell-bar {
  position: absolute;
  top: 0;
  right: 4px;
  left: 4px;
  height: 2.5px;
  border-radius: 0 0 3px 3px;
  background: var(--course);
}

.c-name {
  margin-top: 2px;
  font-size: 9.5px;
  font-weight: 600;
  line-height: 1.28;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
}

.c-meta {
  color: var(--ink-2);
  font-size: 8px;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.c-time {
  margin-top: 1px;
  color: var(--ink-3);
  font-size: 8px;
}

.day-empty {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  color: #c8cfd8;
  font-family: var(--font-mono);
  font-size: 10px;
}

.timetable-empty {
  margin-top: 16px;
  padding: 18px 16px;
  border-radius: 16px;
  background: #fff;
  box-shadow: var(--shadow-card);
  text-align: center;
}

.empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.empty-sub {
  margin: 6px 0 14px;
  color: var(--ink-3);
  font-size: 11px;
  line-height: 1.55;
}

.empty-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.empty-actions .btn-primary,
.empty-actions .btn-ghost {
  height: 40px;
  padding: 0 14px;
  font-size: 12.5px;
}

.timetable-hint {
  margin: 14px 4px 0;
  color: var(--ink-3);
  font-size: 10px;
  line-height: 1.6;
  text-align: center;
}

.course-form {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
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

.form-error {
  margin: 0;
  color: var(--critical);
  font-size: 11.5px;
}

.import-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.import-hint {
  margin: 0;
  color: var(--ink-3);
  font-size: 10.5px;
  line-height: 1.55;
}

.import-area {
  min-height: 150px;
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.7;
  white-space: pre;
}

.example-link {
  align-self: flex-start;
  color: var(--primary);
  font-size: 10.5px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.import-count {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 11.5px;
}

.import-errors {
  margin: 0;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--critical-soft);
  color: var(--critical);
  font-size: 10.5px;
  line-height: 1.5;
}

.grow {
  flex: 1;
}
</style>
