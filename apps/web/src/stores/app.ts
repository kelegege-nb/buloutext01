import { defineStore } from 'pinia';
import type { TaskType } from '@bulou/shared';
import { ApiError, apiRequest } from '@/api/client';
import type {
  AuditLogDto,
  BootstrapDto,
  ClassDto,
  CourseDto,
  CourseInput,
  CreateTaskResult,
  DoneResult,
  ImportCourseResult,
  JoinDto,
  MemberDto,
  TaskDto,
  TaskPayload,
  WeeklyReportDto,
} from '@/api/types';
import { readJson, removeKey, STORAGE, writeJson } from '@/utils/storage';
import { useUiStore } from './ui';

export interface Identity {
  classCode: string;
  classId: string;
  memberId: string;
  nickname: string;
}

export interface PendingTask extends TaskDto {
  pending: true;
  localId: string;
  payload: TaskPayload;
}

interface CacheShape {
  classInfo: ClassDto;
  me: MemberDto;
  members: MemberDto[];
  courses: CourseDto[];
  tasks: TaskDto[];
  savedAt: number;
}

interface TaskPatch {
  title?: string;
  type?: TaskType;
  dueAt?: string;
  courseId?: string;
  submitMethod?: 'online' | 'offline';
  submitLocation?: string | null;
  note?: string | null;
}

export interface SubmitOutcome {
  queued: boolean;
  merged: boolean;
  ignored: boolean;
  task: TaskDto | null;
}

function isAuthFailure(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 401 ||
      error.code === 'MEMBER_NOT_FOUND' ||
      error.code === 'NOT_IN_CLASS')
  );
}

function isNetworkFailure(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500);
}

export const useAppStore = defineStore('app', {
  state: () => ({
    identity: readJson<Identity | null>(STORAGE.identity, null),
    classInfo: null as ClassDto | null,
    me: null as MemberDto | null,
    members: [] as MemberDto[],
    courses: [] as CourseDto[],
    tasks: [] as TaskDto[],
    pending: readJson<PendingTask[]>(STORAGE.pending, []),
    bootstrapped: false,
    restored: false,
    loading: false,
    syncing: false,
    lastSyncedAt: 0,
    serverOffset: 0,
  }),

  getters: {
    isCreator(state): boolean {
      return Boolean(state.me && state.classInfo?.creatorNickname === state.me.nickname);
    },
    memberCount(state): number {
      return state.members.length;
    },
    allTasks(state): TaskDto[] {
      return [...state.tasks, ...state.pending];
    },
    courseById(state) {
      return (id: string): CourseDto | null =>
        state.courses.find((course) => course.id === id) ?? null;
    },
    taskById(state) {
      return (id: string): TaskDto | null =>
        state.tasks.find((task) => task.id === id) ??
        state.pending.find((task) => task.id === id) ??
        null;
    },
  },

  actions: {
    async restore(force = false): Promise<boolean> {
      if (this.restored && !force) return Boolean(this.identity);
      this.restored = true;

      const identity = readJson<Identity | null>(STORAGE.identity, null);
      this.identity = identity;
      this.pending = readJson<PendingTask[]>(STORAGE.pending, []);
      if (!identity) return false;

      const cache = readJson<CacheShape | null>(STORAGE.cache, null);
      if (cache && cache.classInfo.id === identity.classId) {
        this.classInfo = cache.classInfo;
        this.me = cache.me;
        this.members = cache.members;
        this.courses = cache.courses;
        this.tasks = cache.tasks;
        this.bootstrapped = true;
      }

      try {
        await this.fetchBootstrap(true);
        return true;
      } catch (error) {
        if (isAuthFailure(error)) {
          this.clearIdentity();
          return false;
        }
        // 断网时保留本地缓存，看板仍然可看
        return true;
      }
    },

    async fetchBootstrap(silent = false): Promise<void> {
      if (!this.identity) return;
      if (!silent) this.loading = true;
      try {
        const data = await apiRequest<BootstrapDto>(
          `/classes/${this.identity.classCode}/bootstrap`,
          { memberId: this.identity.memberId },
        );
        this.classInfo = data.class;
        this.me = data.me;
        this.members = data.members;
        this.courses = data.courses;
        this.tasks = data.tasks;
        this.serverOffset = new Date(data.serverNow).getTime() - Date.now();
        this.bootstrapped = true;
        this.lastSyncedAt = Date.now();
        this.saveCache();
      } catch (error) {
        if (isAuthFailure(error)) {
          this.clearIdentity();
        }
        throw error;
      } finally {
        if (!silent) this.loading = false;
      }
    },

    async join(code: string, nickname: string): Promise<void> {
      const data = await apiRequest<JoinDto>('/classes/join', {
        method: 'POST',
        body: { code, nickname },
      });
      this.setIdentity({
        classCode: data.class.code,
        classId: data.class.id,
        memberId: data.member.id,
        nickname: data.member.nickname,
      });
      this.classInfo = data.class;
      this.me = data.member;
      this.members = [data.member];
      this.courses = [];
      this.tasks = [];
      this.pending = [];
      writeJson(STORAGE.pending, []);
      await this.fetchBootstrap();
    },

    async createClass(payload: {
      name: string;
      school: string;
      termStart: string;
      termEnd: string;
      nickname: string;
    }): Promise<void> {
      const data = await apiRequest<JoinDto>('/classes', {
        method: 'POST',
        body: payload,
      });
      this.setIdentity({
        classCode: data.class.code,
        classId: data.class.id,
        memberId: data.member.id,
        nickname: data.member.nickname,
      });
      this.classInfo = data.class;
      this.me = data.member;
      this.members = [data.member];
      this.courses = [];
      this.tasks = [];
      this.pending = [];
      writeJson(STORAGE.pending, []);
      await this.fetchBootstrap();
    },

    async submitTask(payload: TaskPayload): Promise<SubmitOutcome> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const ui = useUiStore();

      if (!ui.online) return this.enqueue(payload);

      try {
        const data = await apiRequest<CreateTaskResult>(
          `/classes/${this.identity.classCode}/tasks`,
          {
            method: 'POST',
            memberId: this.identity.memberId,
            body: payload,
          },
        );

        if (!data.ignored) this.applyTask(data.task);
        return {
          queued: false,
          merged: data.merged,
          ignored: data.ignored,
          task: data.task,
        };
      } catch (error) {
        if (isNetworkFailure(error)) return this.enqueue(payload);
        throw error;
      }
    },

    enqueue(payload: TaskPayload): SubmitOutcome {
      const course = this.courseById(payload.courseId);
      if (!course) throw new ApiError('课程不在课表里，先选一门课', 'COURSE_NOT_FOUND', 400);

      const localId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const now = new Date().toISOString();

      const task: PendingTask = {
        id: `pending:${localId}`,
        localId,
        pending: true,
        payload,
        classId: this.classInfo?.id ?? '',
        courseId: payload.courseId,
        courseName: course.name,
        courseColor: course.color,
        courseTeacher: course.teacher,
        courseLocation: course.location,
        title: payload.title,
        type: payload.type,
        dueAt: payload.dueAt,
        submitMethod: payload.submitMethod,
        submitLocation: payload.submitLocation ?? null,
        note: payload.note ?? null,
        status: 'active',
        rawTexts: [payload.rawText],
        confirmCount: 1,
        confirms: [],
        doneCount: 0,
        memberCount: this.members.length || 1,
        myDone: false,
        createdBy: this.me?.id ?? '',
        createdByNickname: this.me?.nickname ?? '',
        createdAt: now,
        updatedAt: now,
        suspectedDuplicate: false,
      };

      this.pending.push(task);
      writeJson(STORAGE.pending, this.pending);
      return { queued: true, merged: false, ignored: false, task };
    },

    async syncPending(): Promise<void> {
      const ui = useUiStore();
      if (this.syncing || !this.identity || !this.pending.length || !ui.online) return;

      this.syncing = true;
      let synced = 0;

      try {
        for (const item of [...this.pending]) {
          try {
            const data = await apiRequest<CreateTaskResult>(
              `/classes/${this.identity.classCode}/tasks`,
              {
                method: 'POST',
                memberId: this.identity.memberId,
                body: item.payload,
              },
            );
            this.pending = this.pending.filter((pending) => pending.localId !== item.localId);
            writeJson(STORAGE.pending, this.pending);
            if (!data.ignored) this.applyTask(data.task);
            synced += 1;
          } catch (error) {
            if (isNetworkFailure(error)) break;
            this.pending = this.pending.filter((pending) => pending.localId !== item.localId);
            writeJson(STORAGE.pending, this.pending);
            if (error instanceof ApiError) {
              ui.toast(`同步失败：${error.message}`, 'error');
            }
          }
        }

        if (synced) {
          this.saveCache();
          ui.toast(`${synced} 条待同步任务已同步`, 'success');
        }
      } finally {
        this.syncing = false;
      }
    },

    removePending(localId: string): void {
      this.pending = this.pending.filter((task) => task.localId !== localId);
      writeJson(STORAGE.pending, this.pending);
    },

    async toggleDone(id: string, done: boolean): Promise<void> {      if (!this.identity) return;
      const ui = useUiStore();
      const task = this.taskById(id);
      if (!task || task.pending) {
        ui.toast('这条还在等待同步', 'info');
        return;
      }
      if (!ui.online) {
        ui.toast('联网后才能同步完成状态', 'error');
        return;
      }

      const data = await apiRequest<DoneResult>(`/tasks/${id}/done`, {
        method: done ? 'POST' : 'DELETE',
        memberId: this.identity.memberId,
      });

      task.doneCount = data.doneCount;
      task.memberCount = data.memberCount;
      task.myDone = data.myDone;
      this.saveCache();
    },

    async updateTask(id: string, patch: TaskPatch): Promise<TaskDto> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const data = await apiRequest<{ task: TaskDto }>(`/tasks/${id}`, {
        method: 'PATCH',
        memberId: this.identity.memberId,
        body: patch,
      });
      this.applyTask(data.task);
      return data.task;
    },

    async deleteTask(id: string): Promise<void> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      await apiRequest(`/tasks/${id}`, {
        method: 'DELETE',
        memberId: this.identity.memberId,
        body: { confirm: true },
      });
      this.tasks = this.tasks.filter((task) => task.id !== id);
      this.saveCache();
    },

    async reportTask(id: string, reason: string): Promise<void> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      await apiRequest(`/tasks/${id}/report`, {
        method: 'POST',
        memberId: this.identity.memberId,
        body: { reason },
      });
    },

    async addCourse(input: CourseInput): Promise<CourseDto> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const data = await apiRequest<{ course: CourseDto }>(
        `/classes/${this.identity.classCode}/courses`,
        {
          method: 'POST',
          memberId: this.identity.memberId,
          body: input,
        },
      );
      this.courses = [...this.courses, data.course].sort(
        (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
      );
      this.saveCache();
      return data.course;
    },

    async importCourses(rows: CourseInput[]): Promise<ImportCourseResult> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const data = await apiRequest<ImportCourseResult>(
        `/classes/${this.identity.classCode}/courses/import`,
        {
          method: 'POST',
          memberId: this.identity.memberId,
          body: { rows },
        },
      );
      this.courses = [...this.courses, ...data.courses].sort(
        (a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime),
      );
      this.saveCache();
      return data;
    },

    async updateClass(patch: {
      name?: string;
      school?: string;
      termStart?: string;
      termEnd?: string;
    }): Promise<void> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const data = await apiRequest<{ class: ClassDto }>(
        `/classes/${this.identity.classCode}`,
        {
          method: 'PATCH',
          memberId: this.identity.memberId,
          body: patch,
        },
      );
      this.classInfo = data.class;
      this.saveCache();
    },

    async removeMember(memberId: string): Promise<void> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      await apiRequest(`/classes/${this.identity.classCode}/members/${memberId}`, {
        method: 'DELETE',
        memberId: this.identity.memberId,
      });
      await this.fetchBootstrap(true);
    },

    async loadAudit(): Promise<AuditLogDto[]> {
      if (!this.identity) return [];
      const data = await apiRequest<{ logs: AuditLogDto[] }>(
        `/classes/${this.identity.classCode}/audit`,
        { memberId: this.identity.memberId },
      );
      return data.logs;
    },

    async loadWeeklyReport(weekStart?: string): Promise<WeeklyReportDto> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const query = weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : '';
      return apiRequest<WeeklyReportDto>(
        `/classes/${this.identity.classCode}/report/weekly${query}`,
        { memberId: this.identity.memberId },
      );
    },

    async fetchTask(id: string): Promise<TaskDto> {
      if (!this.identity) throw new ApiError('请先进入班级', 'NO_IDENTITY', 401);
      const cached = this.taskById(id);
      if (cached) return cached;
      const data = await apiRequest<{ task: TaskDto }>(`/tasks/${id}`, {
        memberId: this.identity.memberId,
      });
      this.applyTask(data.task);
      return data.task;
    },

    applyTask(task: TaskDto): void {
      const index = this.tasks.findIndex((item) => item.id === task.id);
      if (index >= 0) this.tasks.splice(index, 1, task);
      else this.tasks.push(task);
      this.tasks.sort(
        (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
      );
      this.saveCache();
    },

    setIdentity(identity: Identity): void {
      this.identity = identity;
      writeJson(STORAGE.identity, identity);
    },

    saveCache(): void {
      if (!this.classInfo || !this.me) return;
      writeJson(STORAGE.cache, {
        classInfo: this.classInfo,
        me: this.me,
        members: this.members,
        courses: this.courses,
        tasks: this.tasks,
        savedAt: Date.now(),
      } satisfies CacheShape);
    },

    clearIdentity(): void {
      this.identity = null;
      this.classInfo = null;
      this.me = null;
      this.members = [];
      this.courses = [];
      this.tasks = [];
      this.pending = [];
      this.bootstrapped = false;
      this.loading = false;
      removeKey(STORAGE.identity);
      removeKey(STORAGE.cache);
      removeKey(STORAGE.pending);
    },

    logout(): void {
      this.clearIdentity();
      this.restored = true;
    },
  },
});
