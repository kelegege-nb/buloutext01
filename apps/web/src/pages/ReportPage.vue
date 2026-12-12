<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { WeeklyReportDto } from '@/api/types';
import AppShell from '@/components/AppShell.vue';
import PageHeader from '@/components/PageHeader.vue';
import Icon from '@/components/Icon.vue';
import BottomSheet from '@/components/BottomSheet.vue';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { addDays } from '@/utils/date';
import { renderReportImage } from '@/utils/reportImage';

const app = useAppStore();
const ui = useUiStore();

const report = ref<WeeklyReportDto | null>(null);
const loading = ref(true);
const error = ref('');
const generating = ref(false);
const imageOpen = ref(false);
const imageUrl = ref('');
let imageBlob: Blob | null = null;

const rangeText = computed(() => {
  if (!report.value) return '';
  const start = new Date(report.value.range.start);
  const end = addDays(new Date(report.value.range.end), -1);
  return `${start.getMonth() + 1}.${start.getDate()} — ${end.getMonth() + 1}.${end.getDate()}`;
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    report.value = await app.loadWeeklyReport();
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '周报没算出来';
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function generate(): Promise<void> {
  if (!report.value || generating.value) return;
  generating.value = true;
  try {
    const blob = await renderReportImage(report.value);
    imageBlob = blob;
    if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
    imageUrl.value = URL.createObjectURL(blob);
    imageOpen.value = true;
  } catch (caught) {
    ui.toast(caught instanceof Error ? caught.message : '图片没生成出来', 'error');
  } finally {
    generating.value = false;
  }
}

function download(): void {
  if (!imageUrl.value || !report.value) return;
  const link = document.createElement('a');
  link.href = imageUrl.value;
  link.download = `不漏-${report.value.weekLabel}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  ui.toast('图片已保存', 'success');
}

async function share(): Promise<void> {
  if (!imageBlob || !report.value) return;
  const file = new File([imageBlob], `不漏-${report.value.weekLabel}.png`, {
    type: 'image/png',
  });
  const navigatorWithShare = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };

  if (navigatorWithShare.canShare?.({ files: [file] }) && navigatorWithShare.share) {
    try {
      await navigatorWithShare.share({ files: [file], title: '不漏周报' });
    } catch {
      // 用户取消分享
    }
  } else {
    download();
  }
}

function closeImage(): void {
  imageOpen.value = false;
  if (imageUrl.value) {
    URL.revokeObjectURL(imageUrl.value);
    imageUrl.value = '';
  }
  imageBlob = null;
}

onBeforeUnmount(closeImage);
</script>

<template>
  <div class="page-root report-page">
    <AppShell>
      <template #header>
        <PageHeader title="周报" subtitle="WEEKLY · 每周日更新">
          <template #right>
            <button class="icon-btn" type="button" aria-label="重新计算" @click="load">
              <Icon name="refresh" :size="18" />
            </button>
          </template>
        </PageHeader>
      </template>

      <div v-if="loading" class="report-skeleton card">
        <span class="line w40" />
        <span class="line w70 tall" />
        <span class="line w50" />
      </div>

      <div v-else-if="error" class="report-error card">
        <Icon name="alert" :size="24" />
        <h2>周报没算出来</h2>
        <p>{{ error }}</p>
        <button class="btn-ghost" type="button" @click="load">重试</button>
      </div>

      <template v-else-if="report">
        <section class="report-card">
          <div class="paper-head">
            <span class="kicker mono">WEEKLY REPORT</span>
            <span class="week mono">{{ report.weekLabel }}</span>
          </div>

          <h1 class="report-class">{{ report.className }}</h1>
          <p class="report-range mono">
            {{ rangeText }} · {{ report.memberCount }} 人 · {{ report.taskCount }} 件任务
          </p>

          <div class="report-grid">
            <div class="report-stat">
              <span class="num mono">{{ report.myCompleted }}</span>
              <span class="label">本周完成</span>
            </div>
            <div class="report-stat">
              <span class="num mono" :class="{ alert: report.overdue > 0 }">
                {{ report.overdue }}
              </span>
              <span class="label">逾期未交</span>
            </div>
            <div class="report-stat">
              <span class="num mono primary">
                {{ report.classAverage }}<em>%</em>
              </span>
              <span class="label">班级平均完成率</span>
            </div>
            <div class="report-stat">
              <span class="num mono calm">{{ report.streakWeeks }}</span>
              <span class="label">连续未逾期周数</span>
            </div>
          </div>

          <span class="notch left" />
          <span class="notch right" />
          <div class="perforation" />

          <div class="code-row">
            <div>
              <span class="code-label mono">CLASS CODE</span>
              <strong class="code mono">{{ report.classCode }}</strong>
            </div>
            <div class="stamp display">不漏</div>
          </div>

          <p class="report-note">
            班级码是加入这张时间表的唯一入口。把它发给同学，下一个人就不用再问。
          </p>
        </section>

        <div class="report-actions">
          <button class="btn-primary grow" type="button" :disabled="generating" @click="generate">
            <Icon name="image" :size="17" />
            {{ generating ? '生成中…' : '生成周报图片' }}
          </button>
          <button class="btn-ghost" type="button" :disabled="generating" @click="generate">
            <Icon name="share" :size="17" />
            分享
          </button>
        </div>

        <p class="report-foot">
          周报只显示班级总数，不点名谁没交。图片自带班级码，发到群里就是增长入口。
        </p>
      </template>
    </AppShell>

    <BottomSheet
      :open="imageOpen"
      title="周报图片"
      subtitle="带班级码，可以直接发群里"
      @close="closeImage"
    >
      <img v-if="imageUrl" :src="imageUrl" class="report-image" alt="周报图片" />
      <template #footer>
        <button class="btn-ghost" type="button" @click="share">
          <Icon name="share" :size="16" />
          分享
        </button>
        <button class="btn-primary grow" type="button" @click="download">
          <Icon name="download" :size="16" />
          保存图片
        </button>
      </template>
    </BottomSheet>
  </div>
</template>

<style scoped>
.report-card {
  position: relative;
  margin-top: 6px;
  padding: 19px 18px 16px;
  overflow: hidden;
  border-radius: 18px;
  background: #fff;
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.06),
    0 18px 44px rgba(23, 32, 43, 0.06);
  animation: fade-up 0.45s var(--ease-out) both;
}

.paper-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.kicker {
  color: var(--ink-3);
  font-size: 8.5px;
  font-weight: 500;
  letter-spacing: 0.16em;
}

.week {
  color: var(--primary);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
}

.report-class {
  margin: 12px 0 3px;
  color: var(--ink);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.report-range {
  margin: 0;
  color: var(--ink-3);
  font-size: 9.5px;
  letter-spacing: 0.02em;
}

.report-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-top: 17px;
  overflow: hidden;
  border-radius: 13px;
  background: #f9fafc;
}

.report-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 15px 14px 14px;
}

.report-stat:nth-child(1) {
  border-right: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.report-stat:nth-child(2) {
  border-bottom: 1px solid var(--line);
}

.report-stat:nth-child(3) {
  border-right: 1px solid var(--line);
}

.num {
  color: var(--ink);
  font-size: 32px;
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 1;
}

.num em {
  margin-left: 1px;
  font-size: 15px;
  font-style: normal;
  font-weight: 600;
}

.num.alert {
  color: var(--overdue);
}

.num.primary {
  color: var(--primary);
}

.num.calm {
  color: var(--calm);
}

.label {
  color: var(--ink-3);
  font-size: 9.5px;
  letter-spacing: 0.02em;
}

.perforation {
  position: relative;
  margin: 19px -18px 15px;
  border-top: 1.5px dashed rgba(23, 32, 43, 0.14);
}

.notch {
  position: absolute;
  bottom: 96px;
  z-index: 2;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: var(--bg);
}

.notch.left {
  left: -7px;
}

.notch.right {
  right: -7px;
}

.code-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.code-label {
  display: block;
  margin-bottom: 2px;
  color: var(--ink-3);
  font-size: 8.5px;
  letter-spacing: 0.14em;
}

.code {
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 23px;
  font-weight: 700;
  letter-spacing: 0.18em;
}

.stamp {
  display: flex;
  width: 54px;
  height: 54px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: 1.5px solid rgba(179, 74, 74, 0.46);
  border-radius: 4px;
  color: rgba(179, 74, 74, 0.72);
  font-size: 15px;
  letter-spacing: 0.06em;
  transform: rotate(-8deg);
  user-select: none;
}

.report-note {
  margin: 14px 0 0;
  color: var(--ink-3);
  font-size: 9.5px;
  line-height: 1.6;
}

.report-actions {
  display: flex;
  gap: 8px;
  margin-top: 13px;
}

.report-actions .btn-ghost {
  padding: 0 14px;
  font-size: 13px;
}

.report-foot {
  margin: 16px 4px 4px;
  color: var(--ink-3);
  font-size: 9px;
  line-height: 1.65;
  text-align: center;
}

.report-image {
  display: block;
  width: 100%;
  border-radius: 13px;
  box-shadow: 0 8px 26px rgba(23, 32, 43, 0.14);
}

.report-skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 6px;
  padding: 20px;
}

.line {
  display: block;
  height: 12px;
  border-radius: 6px;
  background: #eef1f5;
  animation: pulse-soft 1.6s ease-in-out infinite;
}

.line.tall {
  height: 60px;
}

.w40 {
  width: 40%;
}

.w50 {
  width: 50%;
}

.w70 {
  width: 70%;
}

.report-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 8px;
  padding: 26px 18px;
  color: var(--ink-3);
  text-align: center;
}

.report-error h2 {
  margin: 9px 0 4px;
  color: var(--ink);
  font-size: 15px;
}

.report-error p {
  margin: 0 0 14px;
  font-size: 11px;
}

.grow {
  flex: 1;
}
</style>
