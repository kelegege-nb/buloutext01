<script setup lang="ts">
import { computed, ref } from 'vue';
import { useUiStore } from '@/stores/ui';
import Icon from './Icon.vue';

const props = defineProps<{ modelValue: string }>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  submit: [];
  camera: [file: File];
}>();

const ui = useUiStore();
const listening = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);

interface RecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: unknown) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type RecognitionConstructor = new () => RecognitionInstance;

let recognition: RecognitionInstance | null = null;

const canSend = computed(() => props.modelValue.trim().length > 0);

function update(value: string): void {
  emit('update:modelValue', value);
}

function submit(): void {
  if (canSend.value) emit('submit');
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submit();
  }
}

function toggleVoice(): void {
  if (listening.value) {
    recognition?.stop();
    return;
  }

  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };

  const Recognition = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  if (!Recognition) {
    ui.toast('这个浏览器不支持语音输入，直接打字更快', 'error');
    return;
  }

  const instance = new Recognition();
  instance.lang = 'zh-CN';
  instance.interimResults = true;
  instance.continuous = false;
  listening.value = true;

  instance.onresult = (event: unknown) => {
    const resultEvent = event as {
      resultIndex: number;
      results: ArrayLike<ArrayLike<{ transcript: string }>>;
    };
    let text = '';
    for (let i = resultEvent.resultIndex; i < resultEvent.results.length; i += 1) {
      text += resultEvent.results[i][0]?.transcript ?? '';
    }
    if (text.trim()) update(text.trim());
  };

  instance.onerror = () => {
    listening.value = false;
    ui.toast('没听清，再试一次', 'error');
  };

  instance.onend = () => {
    listening.value = false;
  };

  recognition = instance;

  try {
    instance.start();
  } catch {
    listening.value = false;
    ui.toast('语音输入启动失败', 'error');
  }
}

function openCamera(): void {
  fileInput.value?.click();
}

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit('camera', file);
  input.value = '';
}
</script>

<template>
  <div class="composer glass">
    <div class="pill" :class="{ listening }">
      <input
        :value="modelValue"
        class="composer-input"
        type="text"
        :placeholder="listening ? '正在听…' : '下周三交高数作业'"
        enterkeyhint="send"
        autocomplete="off"
        aria-label="一句话录入任务"
        @input="update(($event.target as HTMLInputElement).value)"
        @keydown="onKeydown"
      />

      <button
        class="mini-btn"
        :class="{ active: listening }"
        type="button"
        aria-label="语音输入"
        @click="toggleVoice"
      >
        <Icon :name="listening ? 'loader' : 'mic'" :size="17" :class="{ spin: listening }" />
      </button>

      <button class="mini-btn" type="button" aria-label="拍照识别" @click="openCamera">
        <Icon name="camera" :size="17" />
      </button>

      <button
        class="send-btn"
        type="button"
        :disabled="!canSend"
        aria-label="解析并添加"
        @click="submit"
      >
        <Icon name="send" :size="16" />
      </button>
    </div>

    <input
      ref="fileInput"
      class="sr-only"
      type="file"
      accept="image/*"
      capture="environment"
      @change="onFile"
    />
  </div>
</template>

<style scoped>
.composer {
  flex: none;
  padding: 8px 12px;
  box-shadow:
    0 -1px 0 rgba(23, 32, 43, 0.05),
    0 -10px 30px rgba(23, 32, 43, 0.05);
}

.pill {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 46px;
  padding: 0 5px 0 14px;
  border-radius: 16px;
  background: #fff;
  box-shadow: var(--shadow-card);
  transition: box-shadow 0.2s ease;
}

.pill:focus-within {
  box-shadow:
    0 0 0 2px rgba(43, 109, 229, 0.18),
    0 6px 18px rgba(23, 32, 43, 0.08);
}

.pill.listening {
  box-shadow:
    0 0 0 2px rgba(229, 72, 77, 0.16),
    0 6px 18px rgba(23, 32, 43, 0.08);
}

.composer-input {
  flex: 1;
  min-width: 0;
  padding: 0;
  font-size: 14px;
  letter-spacing: 0.01em;
}

.mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 10px;
  color: var(--ink-3);
  transition:
    background 0.18s ease,
    color 0.18s ease;
}

.mini-btn:hover {
  background: #f2f4f7;
  color: var(--ink-2);
}

.mini-btn.active {
  background: var(--primary-soft);
  color: var(--primary);
  animation: pulse-soft 1.6s ease-in-out infinite;
}

.send-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex: none;
  margin-left: 2px;
  border-radius: 11px;
  background: var(--primary);
  color: #fff;
  box-shadow: 0 5px 12px rgba(43, 109, 229, 0.24);
  transition:
    background 0.18s ease,
    opacity 0.18s ease,
    transform 0.16s var(--ease-out);
}

.send-btn:hover {
  background: var(--primary-ink);
}

.send-btn:active {
  transform: scale(0.94);
}

.send-btn:disabled {
  background: #dbe2ec;
  box-shadow: none;
  cursor: not-allowed;
  opacity: 0.85;
}

.spin {
  animation: spin 1s linear infinite;
}
</style>
