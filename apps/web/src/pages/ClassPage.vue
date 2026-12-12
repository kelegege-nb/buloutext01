<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { AuditLogDto, MemberDto } from '@/api/types';
import AppShell from '@/components/AppShell.vue';
import PageHeader from '@/components/PageHeader.vue';
import Icon from '@/components/Icon.vue';
import MemberAvatar from '@/components/MemberAvatar.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { runReminderCheck } from '@/utils/notifications';
import {
  formatClock,
  formatDateRange,
  formatJoinedAt,
  formatMonthDay,
  toDateInput,
} from '@/utils/date';

const app = useAppStore();
const ui = useUiStore();
const router = useRouter();

const classInfo = computed(() => app.classInfo);
const me = computed(() => app.me);

const audit = ref<AuditLogDto[]>([]);
const auditLoading = ref(false);
const toolkitTab = ref<'reports' | 'deletes'>('reports');
const toolkitError = ref('');

const editClassOpen = ref(false);
const formName = ref('');
const formSchool = ref('');
const formStart = ref('');
const formEnd = ref('');
const classError = ref('');
const savingClass = ref(false);

const kickTarget = ref<MemberDto | null>(null);
const kicking = ref(false);
const logoutOpen = ref(false);

const reminderDefs = [
  { offset: 72, label: '提前 3 天', sub: '周日晚上提醒下周的截止' },
  { offset: 24, label: '提前 1 天', sub: '截止前一天同一时间' },
  { offset: 3, label: '提前 3 小时', sub: '最后一班提醒' },
];

const reports = computed(() => audit.value.filter((log) => log.action === 'task.report'));
const deletions = computed(() => audit.value.filter((log) => log.action === 'task.delete'));

const notificationGranted = computed(
  () => ui.notificationPermission === 'granted',
);

onMounted(() => {
  if (app.isCreator) void loadAudit();
});

async function loadAudit(): Promise<void> {
  auditLoading.value = true;
  toolkitError.value = '';
  try {
    audit.value = await app.loadAudit();
  } catch (caught) {
    toolkitError.value = caught instanceof Error ? caught.message : '操作记录没加载出来';
  } finally {
    auditLoading.value = false;
  }
}

async function copyCode(): Promise<void> {
  if (!classInfo.value) return;
  try {
    await navigator.clipboard.writeText(classInfo.value.code);
    ui.toast('班级码已复制', 'success');
  } catch {
    ui.toast('复制失败，长按班级码手动复制', 'error');
  }
}

function openClassEdit(): void {
  if (!classInfo.value) return;
  formName.value = classInfo.value.name;
  formSchool.value = classInfo.value.school;
  formStart.value = toDateInput(classInfo.value.termStart);
  formEnd.value = toDateInput(classInfo.value.termEnd);
  classError.value = '';
  editClassOpen.value = true;
}

async function saveClass(): Promise<void> {
  classError.value = '';
  if (!formName.value.trim() || !formSchool.value.trim()) {
    classError.value = '班级名称和学校不能为空';
    return;
  }
  if (!formStart.value || !formEnd.value) {
    classError.value = '选一下学期起止';
    return;
  }
  if (new Date(formEnd.value) <= new Date(formStart.value)) {
    classError.value = '学期结束要晚于开始';
    return;
  }

  savingClass.value = true;
  try {
    await app.updateClass({
      name: formName.value.trim(),
      school: formSchool.value.trim(),
      termStart: new Date(formStart.value).toISOString(),
      termEnd: new Date(formEnd.value).toISOString(),
    });
    editClassOpen.value = false;
    ui.toast('班级信息已更新', 'success');
  } catch (caught) {
    classError.value = caught instanceof Error ? caught.message : '没保存上';
  } finally {
    savingClass.value = false;
  }
}

async function confirmKick(): Promise<void> {
  if (!kickTarget.value) return;
  kicking.value = true;
  try {
    const nickname = kickTarget.value.nickname;
    await app.removeMember(kickTarget.value.id);
    kickTarget.value = null;
    ui.toast(`已移除 ${nickname}`, 'success');
    void loadAudit();
  } catch (caught) {
    ui.toast(caught instanceof Error ? caught.message : '移除失败', 'error');
  } finally {
    kicking.value = false;
  }
}

async function requestNotifications(): Promise<void> {
  const granted = await ui.enableNotifications();
  if (granted) runReminderCheck();
}

function logout(): void {
  logoutOpen.value = false;
  app.logout();
  void router.replace('/join');
}

function formatMoment(value: string): string {
  const date = new Date(value);
  return `${formatMonthDay(date)} ${formatClock(date)}`;
}

function detailText(log: AuditLogDto, key: string): string {
  const value = log.detail[key];
  return typeof value === 'string' ? value : '';
}
</script>

<template>
  <div class="page-root class-page">
    <AppShell>
      <template #header>
        <PageHeader title="班级" subtitle="CLASS">
          <template #right>
            <button
              v-if="app.isCreator"
              class="icon-btn"
              type="button"
              aria-label="编辑班级信息"
              @click="openClassEdit"
            >
              <Icon name="edit" :size="18" />
            </button>
          </template>
        </PageHeader>
      </template>

      <template v-if="classInfo && me">
        <section class="identity-card card">
          <div class="identity-main">
            <MemberAvatar :name="me.nickname" :seed="me.avatarSeed" :size="52" />
            <div class="identity-copy">
              <div class="name-row">
                <h1>{{ me.nickname }}</h1>
                <span v-if="app.isCreator" class="creator-badge">创建者</span>
              </div>
              <p>{{ classInfo.name }} · {{ classInfo.school }}</p>
            </div>
          </div>

          <div class="code-box">
            <span class="code-label mono">班级码</span>
            <strong class="code mono">{{ classInfo.code }}</strong>
            <button class="copy-btn" type="button" aria-label="复制班级码" @click="copyCode">
              <Icon name="copy" :size="15" />
            </button>
          </div>
        </section>

        <section class="info-card card">
          <div class="card-title">
            <h2>班级信息</h2>
            <button v-if="app.isCreator" class="edit-link" type="button" @click="openClassEdit">
              编辑
            </button>
          </div>
          <div class="info-rows">
            <div class="info-row">
              <span>学校</span>
              <strong>{{ classInfo.school }}</strong>
            </div>
            <div class="info-row">
              <span>学期</span>
              <strong class="mono">{{ formatDateRange(classInfo.termStart, classInfo.termEnd) }}</strong>
            </div>
            <div class="info-row">
              <span>人数</span>
              <strong class="mono">{{ app.memberCount }}/200</strong>
            </div>
          </div>
        </section>

        <section class="members-card card">
          <div class="card-title">
            <h2>班级成员</h2>
            <span class="mono">{{ app.memberCount }} 人</span>
          </div>
          <ul class="member-list">
            <li v-for="member in app.members" :key="member.id" class="member-row">
              <MemberAvatar :name="member.nickname" :seed="member.avatarSeed" :size="30" />
              <div class="member-copy">
                <strong>{{ member.nickname }}</strong>
                <span>{{ formatJoinedAt(member.joinedAt) }}</span>
              </div>
              <span
                v-if="member.nickname === classInfo.creatorNickname"
                class="creator-badge"
              >创建者</span>
              <button
                v-else-if="app.isCreator"
                class="kick-btn"
                type="button"
                @click="kickTarget = member"
              >
                移除
              </button>
            </li>
          </ul>
        </section>

        <section class="reminders-card card">
          <div class="card-title">
            <h2>提醒</h2>
            <span class="mono">{{ notificationGranted ? '已开启' : '未开启' }}</span>
          </div>

          <div class="reminder-rows">
            <div v-for="item in reminderDefs" :key="item.offset" class="reminder-row">
              <div class="reminder-copy">
                <strong>{{ item.label }}</strong>
                <span>{{ item.sub }}</span>
              </div>
              <button
                class="switch"
                :class="{ on: ui.reminderPrefs[item.offset] }"
                type="button"
                :aria-label="item.label"
                @click="ui.setReminder(item.offset, !ui.reminderPrefs[item.offset])"
              >
                <span />
              </button>
            </div>
          </div>

          <button
            v-if="notificationGranted"
            class="permission-row granted"
            type="button"
            @click="ui.toast('通知已开启 · 页面保持打开时最可靠')"
          >
            <span class="status-dot" />
            浏览器通知已开启
          </button>
          <button
            v-else-if="ui.notificationPermission === 'denied'"
            class="permission-row denied"
            type="button"
            @click="ui.toast('去浏览器设置里允许通知', 'error')"
          >
            <Icon name="bell-off" :size="15" />
            通知被浏览器拦截了，去设置里打开
          </button>
          <button
            v-else
            class="permission-row action"
            type="button"
            @click="requestNotifications"
          >
            <Icon name="bell" :size="15" />
            开启浏览器通知
          </button>

          <p class="reminder-note">
            提醒走浏览器通知，页面保持打开时最可靠；浏览器关掉后是否补发由系统决定。
          </p>
        </section>

        <section v-if="app.isCreator" class="toolkit-card card">
          <div class="card-title">
            <h2>创建者工具</h2>
            <span class="mono">{{ auditLoading ? '读取中…' : '最近 50 条' }}</span>
          </div>

          <div class="toolkit-tabs">
            <button
              type="button"
              :class="{ active: toolkitTab === 'reports' }"
              @click="toolkitTab = 'reports'"
            >
              待处理举报
              <span class="count">{{ reports.length }}</span>
            </button>
            <button
              type="button"
              :class="{ active: toolkitTab === 'deletes' }"
              @click="toolkitTab = 'deletes'"
            >
              最近删除
              <span class="count">{{ deletions.length }}</span>
            </button>
          </div>

          <p v-if="toolkitError" class="toolkit-error">{{ toolkitError }}</p>

          <div v-if="toolkitTab === 'reports'" class="log-list">
            <p v-if="!reports.length && !auditLoading" class="toolkit-empty">还没有举报。</p>
            <div v-for="log in reports.slice(0, 6)" :key="log.id" class="log-row">
              <div class="log-main">
                <strong>{{ detailText(log, 'title') || '任务' }}</strong>
                <p>{{ detailText(log, 'reason') }}</p>
              </div>
              <div class="log-meta">
                <span>{{ log.actorNickname }}</span>
                <span class="mono">{{ formatMoment(log.createdAt) }}</span>
                <button
                  v-if="app.taskById(log.targetId)"
                  class="log-link"
                  type="button"
                  @click="router.push(`/task/${log.targetId}`)"
                >
                  查看
                </button>
                <span v-else class="log-gone">任务已删除</span>
              </div>
            </div>
          </div>

          <div v-else class="log-list">
            <p v-if="!deletions.length && !auditLoading" class="toolkit-empty">还没有删除记录。</p>
            <div v-for="log in deletions.slice(0, 6)" :key="log.id" class="log-row">
              <div class="log-main">
                <strong>{{ detailText(log, 'title') || '任务' }}</strong>
                <p>已从全班看板移除</p>
              </div>
              <div class="log-meta">
                <span>{{ log.actorNickname }}</span>
                <span class="mono">{{ formatMoment(log.createdAt) }}</span>
              </div>
            </div>
          </div>

          <p class="toolkit-note">
            删除和举报都会记录操作人，防止有人误删全班的任务。
          </p>
        </section>

        <button class="logout-btn" type="button" @click="logoutOpen = true">
          退出当前身份
        </button>

        <p class="class-foot">
          不漏 · 一个班只要一个人录入，全班都不会漏交。
        </p>
      </template>

      <div v-else class="class-loading card">
        <span class="line" />
        <span class="line short" />
      </div>
    </AppShell>

    <BottomSheet
      :open="editClassOpen"
      title="编辑班级信息"
      subtitle="只有创建者能改"
      @close="editClassOpen = false"
    >
      <div class="class-form">
        <label class="field">
          <span class="field-label">班级名称</span>
          <input v-model="formName" class="field-input" maxlength="40" />
        </label>
        <label class="field">
          <span class="field-label">学校</span>
          <input v-model="formSchool" class="field-input" maxlength="40" />
        </label>
        <div class="field-row">
          <label class="field">
            <span class="field-label">学期开始</span>
            <input v-model="formStart" class="field-input mono" type="date" />
          </label>
          <label class="field">
            <span class="field-label">学期结束</span>
            <input v-model="formEnd" class="field-input mono" type="date" />
          </label>
        </div>
        <p v-if="classError" class="form-error">{{ classError }}</p>
        <button class="btn-primary" type="button" :disabled="savingClass" @click="saveClass">
          {{ savingClass ? '保存中…' : '保存' }}
        </button>
      </div>
    </BottomSheet>

    <BottomSheet
      :open="Boolean(kickTarget)"
      title="移除成员"
      subtitle="创建者操作"
      @close="kickTarget = null"
    >
      <p class="kick-warning">
        移除「{{ kickTarget?.nickname }}」后，这个人的完成记录会一起删除，但不会影响任务本身。
      </p>
      <template #footer>
        <button class="btn-ghost" type="button" @click="kickTarget = null">取消</button>
        <button class="btn-danger grow" type="button" :disabled="kicking" @click="confirmKick">
          {{ kicking ? '移除中…' : '确认移除' }}
        </button>
      </template>
    </BottomSheet>

    <BottomSheet
      :open="logoutOpen"
      title="退出当前身份"
      subtitle="本地身份"
      @close="logoutOpen = false"
    >
      <p class="kick-warning">
        退出后会清掉本机的身份和待同步任务。下次用同一昵称重新进入即可。
      </p>
      <template #footer>
        <button class="btn-ghost" type="button" @click="logoutOpen = false">取消</button>
        <button class="btn-danger grow" type="button" @click="logout">确认退出</button>
      </template>
    </BottomSheet>
  </div>
</template>

<style scoped>
.identity-card {
  margin-top: 4px;
  padding: 16px;
  animation: fade-up 0.42s var(--ease-out) both;
}

.identity-main {
  display: flex;
  align-items: center;
  gap: 12px;
}

.identity-copy {
  min-width: 0;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 7px;
}

.name-row h1 {
  margin: 0;
  color: var(--ink);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.identity-copy p {
  margin: 4px 0 0;
  color: var(--ink-3);
  font-size: 10.5px;
}

.creator-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 8.5px;
  font-weight: 600;
  white-space: nowrap;
}

.code-box {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--primary-soft);
}

.code-label {
  color: var(--primary);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.1em;
}

.code {
  color: var(--primary-ink);
  font-family: var(--font-mono);
  font-size: 21px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-left: auto;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.7);
  color: var(--primary);
}

.card-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.card-title h2 {
  margin: 0;
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
}

.card-title span {
  color: var(--ink-3);
  font-size: 9px;
}

.edit-link {
  color: var(--primary);
  font-size: 10.5px;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.info-card,
.members-card,
.reminders-card,
.toolkit-card {
  margin-top: 12px;
  padding: 14px;
}

.info-rows {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin-top: 8px;
}

.info-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-top: 1px solid var(--line);
}

.info-row:first-child {
  border-top: 0;
}

.info-row span {
  color: var(--ink-3);
  font-size: 10px;
}

.info-row strong {
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 500;
  text-align: right;
}

.member-list {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin-top: 8px;
}

.member-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
}

.member-row:first-child {
  border-top: 0;
}

.member-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 1px;
}

.member-copy strong {
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 500;
}

.member-copy span {
  color: var(--ink-3);
  font-size: 9px;
}

.kick-btn {
  flex: none;
  height: 25px;
  padding: 0 9px;
  border-radius: 7px;
  background: var(--critical-soft);
  color: var(--critical);
  font-size: 9.5px;
  font-weight: 500;
}

.reminder-rows {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin-top: 8px;
}

.reminder-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-top: 1px solid var(--line);
}

.reminder-row:first-child {
  border-top: 0;
}

.reminder-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.reminder-copy strong {
  color: var(--ink);
  font-size: 11.5px;
  font-weight: 500;
}

.reminder-copy span {
  color: var(--ink-3);
  font-size: 9px;
}

.switch {
  position: relative;
  width: 40px;
  height: 23px;
  flex: none;
  border-radius: 999px;
  background: #dfe4ea;
  transition: background 0.2s ease;
}

.switch span {
  position: absolute;
  top: 2.5px;
  left: 2.5px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(23, 32, 43, 0.18);
  transition: transform 0.2s var(--ease-out);
}

.switch.on {
  background: var(--primary);
}

.switch.on span {
  transform: translateX(17px);
}

.permission-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 6px;
  margin-top: 9px;
  padding: 9px 11px;
  border-radius: 10px;
  font-size: 10.5px;
  text-align: left;
}

.permission-row.granted {
  background: var(--calm-soft);
  color: var(--calm);
}

.permission-row.denied {
  background: var(--amber-soft);
  color: var(--amber-ink);
}

.permission-row.action {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--calm);
}

.reminder-note {
  margin: 9px 0 0;
  color: var(--ink-3);
  font-size: 9px;
  line-height: 1.55;
}

.toolkit-tabs {
  display: flex;
  gap: 5px;
  margin-top: 10px;
  padding: 3px;
  border-radius: 10px;
  background: #f0f2f5;
}

.toolkit-tabs button {
  display: flex;
  height: 31px;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border-radius: 8px;
  color: var(--ink-2);
  font-size: 10.5px;
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.toolkit-tabs button.active {
  background: #fff;
  color: var(--ink);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(23, 32, 43, 0.07);
}

.count {
  display: inline-flex;
  align-items: center;
  height: 15px;
  padding: 0 4px;
  border-radius: 4px;
  background: #e7ebf0;
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: 8px;
}

.toolkit-tabs button.active .count {
  background: var(--primary-soft);
  color: var(--primary);
}

.log-list {
  margin-top: 4px;
}

.toolkit-empty {
  margin: 12px 0;
  color: var(--ink-3);
  font-size: 10.5px;
  text-align: center;
}

.log-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
}

.log-main {
  min-width: 0;
  flex: 1;
}

.log-main strong {
  display: block;
  color: var(--ink);
  font-size: 11px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.log-main p {
  margin: 2px 0 0;
  color: var(--ink-3);
  font-size: 9.5px;
  line-height: 1.4;
}

.log-meta {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  color: var(--ink-3);
  font-size: 8.5px;
}

.log-link {
  margin-top: 2px;
  color: var(--primary);
  font-size: 9px;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.log-gone {
  margin-top: 2px;
  color: var(--ink-3);
  font-size: 8.5px;
}

.toolkit-error {
  margin: 8px 0 0;
  color: var(--critical);
  font-size: 10px;
}

.toolkit-note {
  margin: 10px 0 0;
  color: var(--ink-3);
  font-size: 9px;
  line-height: 1.55;
}

.logout-btn {
  display: block;
  width: 100%;
  margin-top: 16px;
  padding: 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.7);
  box-shadow: var(--shadow-card);
  color: var(--ink-2);
  font-size: 11.5px;
}

.class-foot {
  margin: 16px 0 4px;
  color: var(--ink-3);
  font-size: 9px;
  line-height: 1.6;
  text-align: center;
}

.class-form {
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.form-error {
  margin: 0;
  color: var(--critical);
  font-size: 11px;
}

.kick-warning {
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

.class-loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 8px;
  padding: 20px;
}

.line {
  display: block;
  width: 70%;
  height: 12px;
  border-radius: 6px;
  background: #eef1f5;
  animation: pulse-soft 1.6s ease-in-out infinite;
}

.line.short {
  width: 40%;
}
</style>
