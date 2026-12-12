import { onBeforeUnmount, onMounted, ref } from 'vue';

/** 定时刷新的“现在”，让倒计时和紧急度自己走动。 */
export function useNow(interval = 30_000) {
  const now = ref(Date.now());
  let timer: number | undefined;

  onMounted(() => {
    now.value = Date.now();
    timer = window.setInterval(() => {
      now.value = Date.now();
    }, interval);
  });

  onBeforeUnmount(() => {
    if (timer) window.clearInterval(timer);
  });

  return now;
}
