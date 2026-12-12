<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '@/stores/app';
import { useUiStore } from '@/stores/ui';
import { addDays, toDateInput } from '@/utils/date';
import Icon from '@/components/Icon.vue';
import RadarMark from '@/components/RadarMark.vue';

const app = useAppStore();
const ui = useUiStore();
const router = useRouter();
const route = useRoute();

const mode = ref<'join' | 'create'>('join');
const code = ref('');
const nickname = ref('');
const className = ref('');
const school = ref('');
const termStart = ref(toDateInput(new Date()));
const termEnd = ref(toDateInput(addDays(new Date(), 150)));
const loading = ref(false);
const error = ref('');

const redirect = computed(() => {
  const raw = route.query.redirect;
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('/join')) {
    return raw.split('?')[0] || '/board';
  }
  return '/board';
});

function switchMode(next: 'join' | 'create'): void {
  mode.value = next;
  error.value = '';
}

function onCodeInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  code.value = value.replace(/\D/g, '').slice(0, 6);
}

async function submitJoin(): Promise<void> {
  error.value = '';
  if (!/^\d{6}$/.test(code.value)) {
    error.value = '班级码是六位数字';
    return;
  }
  if (!nickname.value.trim()) {
    error.value = '写一个班里认识你的昵称';
    return;
  }

  loading.value = true;
  try {
    await app.join(code.value, nickname.value.trim());
    await router.push(redirect.value);
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '进入失败，稍后再试';
  } finally {
    loading.value = false;
  }
}

async function submitCreate(): Promise<void> {
  error.value = '';
  if (!className.value.trim()) {
    error.value = '给班级起个名字';
    return;
  }
  if (!school.value.trim()) {
    error.value = '写一下学校';
    return;
  }
  if (!nickname.value.trim()) {
    error.value = '写一个班里认识你的昵称';
    return;
  }
  if (!termStart.value || !termEnd.value) {
    error.value = '选一下学期的起止日期';
    return;
  }
  if (new Date(termEnd.value) <= new Date(termStart.value)) {
    error.value = '学期结束要晚于开始';
    return;
  }

  loading.value = true;
  try {
    await app.createClass({
      name: className.value.trim(),
      school: school.value.trim(),
      termStart: new Date(termStart.value).toISOString(),
      termEnd: new Date(termEnd.value).toISOString(),
      nickname: nickname.value.trim(),
    });
    ui.toast('班级建好了，把班级码发到群里', 'success');
    await router.push('/board');
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '创建失败，稍后再试';
  } finally {
    loading.value = false;
  }
}

function submit(): void {
  if (mode.value === 'join') void submitJoin();
  else void submitCreate();
}

async function tryDemo(): Promise<void> {
  code.value = '202601';
  nickname.value = '学委';
  await submitJoin();
}
</script>

<template>
  <div class="join-page">
    <div class="hero">
      <div class="hero-copy">
        <p class="kicker mono">BULOU · 班级作业雷达</p>
        <h1 class="wordmark display">
          不漏
          <svg class="underline" viewBox="0 0 120 12" fill="none" aria-hidden="true">
            <path
              d="M3 8.5C24 4.5 46 3.5 70 5.5c17 1.4 31 2.6 47 1"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
            />
          </svg>
        </h1>
        <p class="tagline">一个班只要一个人录入，<br />全班都不会漏交。</p>
      </div>
      <div class="hero-radar">
        <RadarMark :size="122" />
      </div>
    </div>

    <form class="form-card" @submit.prevent="submit">
      <div class="segmented mode-tabs">
        <button
          type="button"
          :class="{ active: mode === 'join' }"
          @click="switchMode('join')"
        >
          进入班级
        </button>
        <button
          type="button"
          :class="{ active: mode === 'create' }"
          @click="switchMode('create')"
        >
          创建班级
        </button>
      </div>

      <template v-if="mode === 'join'">
        <label class="field">
          <span class="field-label">班级码</span>
          <input
            :value="code"
            class="code-input mono"
            type="text"
            inputmode="numeric"
            maxlength="6"
            placeholder="000000"
            autocomplete="one-time-code"
            @input="onCodeInput"
          />
        </label>

        <label class="field">
          <span class="field-label">昵称</span>
          <input
            v-model="nickname"
            class="field-input"
            type="text"
            maxlength="20"
            placeholder="用班里认识你的名字"
            autocomplete="nickname"
          />
        </label>

        <p class="hint">昵称就是你的身份，下次打开自动登录。</p>

        <p v-if="error" class="error">{{ error }}</p>

        <button class="btn-primary submit" type="submit" :disabled="loading">
          <span>{{ loading ? '进入中…' : '进入班级' }}</span>
          <Icon v-if="!loading" name="chevron-right" :size="16" />
        </button>

        <button class="demo-link" type="button" :disabled="loading" @click="tryDemo">
          没有班级码？用示例班级 202601 看看
        </button>
      </template>

      <template v-else>
        <div class="field-row">
          <label class="field">
            <span class="field-label">班级名称</span>
            <input
              v-model="className"
              class="field-input"
              type="text"
              maxlength="40"
              placeholder="例如：软件 2301"
            />
          </label>
          <label class="field">
            <span class="field-label">学校</span>
            <input
              v-model="school"
              class="field-input"
              type="text"
              maxlength="40"
              placeholder="例如：示例大学"
            />
          </label>
        </div>

        <div class="field-row">
          <label class="field">
            <span class="field-label">学期开始</span>
            <input v-model="termStart" class="field-input mono" type="date" />
          </label>
          <label class="field">
            <span class="field-label">学期结束</span>
            <input v-model="termEnd" class="field-input mono" type="date" />
          </label>
        </div>

        <label class="field">
          <span class="field-label">你的昵称</span>
          <input
            v-model="nickname"
            class="field-input"
            type="text"
            maxlength="20"
            placeholder="创建者会拥有管理权限"
            autocomplete="nickname"
          />
        </label>

        <p class="hint">建好后把班级码发到群里，其他人输码加昵称就能进。</p>

        <p v-if="error" class="error">{{ error }}</p>

        <button class="btn-primary submit" type="submit" :disabled="loading">
          <span>{{ loading ? '创建中…' : '创建并进入' }}</span>
          <Icon v-if="!loading" name="chevron-right" :size="16" />
        </button>
      </template>
    </form>

    <footer class="join-foot">
      <span class="mono">班级码 + 昵称</span>
      <span class="dot" />
      <span>十秒进入</span>
      <span class="dot" />
      <span>不用手机号</span>
    </footer>
  </div>
</template>

<style scoped>
.join-page {
  display: flex;
  flex-direction: column;
  padding: 30px 20px calc(24px + env(safe-area-inset-bottom));
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.join-page::-webkit-scrollbar {
  display: none;
}

.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  animation: fade-up 0.55s var(--ease-out) both;
}

.hero-copy {
  min-width: 0;
}

.kicker {
  margin: 0 0 12px;
  color: var(--ink-3);
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.16em;
}

.wordmark {
  position: relative;
  display: inline-block;
  margin: 0;
  color: var(--ink);
  font-size: 64px;
  font-weight: 400;
  letter-spacing: 0.04em;
  line-height: 1;
}

.underline {
  position: absolute;
  right: -4px;
  bottom: -10px;
  width: 118px;
  color: var(--primary);
  opacity: 0.55;
  transform: rotate(-1.5deg);
}

.tagline {
  margin: 20px 0 0;
  color: var(--ink-2);
  font-size: 13.5px;
  letter-spacing: 0.01em;
  line-height: 1.75;
}

.hero-radar {
  flex: none;
  margin-right: -6px;
  opacity: 0.92;
}

.form-card {
  display: flex;
  flex-direction: column;
  gap: 15px;
  margin-top: 26px;
  padding: 16px;
  border-radius: 22px;
  background: #fff;
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.06),
    0 18px 44px rgba(23, 32, 43, 0.07);
  animation: fade-up 0.55s var(--ease-out) 0.08s both;
}

.mode-tabs {
  margin-bottom: 2px;
}

.code-input {
  width: 100%;
  height: 54px;
  padding-left: 0.34em;
  border-radius: 13px;
  background: #f2f4f7;
  color: var(--ink);
  font-family: var(--font-mono);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0.34em;
  text-align: center;
  transition:
    background 0.18s ease,
    box-shadow 0.18s ease;
}

.code-input::placeholder {
  color: #c4ccd6;
  font-weight: 400;
  letter-spacing: 0.34em;
}

.code-input:focus {
  background: #fff;
  box-shadow: 0 0 0 2px rgba(43, 109, 229, 0.25);
}

.field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.hint {
  margin: -4px 0 0;
  color: var(--ink-3);
  font-size: 10.5px;
  line-height: 1.55;
}

.error {
  margin: -4px 0 0;
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--critical-soft);
  color: var(--critical);
  font-size: 11.5px;
  line-height: 1.5;
}

.submit {
  width: 100%;
  margin-top: 2px;
}

.demo-link {
  align-self: center;
  padding: 2px 4px;
  color: var(--ink-3);
  font-size: 10.5px;
  text-decoration: underline;
  text-decoration-style: dashed;
  text-underline-offset: 4px;
  transition: color 0.18s ease;
}

.demo-link:hover {
  color: var(--primary);
}

.join-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 22px;
  color: var(--ink-3);
  font-size: 9px;
  letter-spacing: 0.05em;
  animation: fade-in 0.6s ease 0.2s both;
}

.dot {
  width: 3px;
  height: 3px;
  border-radius: 999px;
  background: var(--ink-3);
  opacity: 0.45;
}

@media (max-width: 360px) {
  .wordmark {
    font-size: 56px;
  }

  .hero-radar {
    transform: scale(0.82);
    transform-origin: right center;
  }
}
</style>
