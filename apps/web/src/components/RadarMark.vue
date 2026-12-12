<script setup lang="ts">
withDefaults(
  defineProps<{
    size?: number;
    animated?: boolean;
  }>(),
  { size: 140, animated: true },
);
</script>

<template>
  <div
    class="radar-mark"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  >
    <svg viewBox="0 0 200 200" fill="none">
      <circle cx="100" cy="100" r="88" stroke="currentColor" stroke-opacity="0.13" />
      <circle cx="100" cy="100" r="61" stroke="currentColor" stroke-opacity="0.15" />
      <circle cx="100" cy="100" r="34" stroke="currentColor" stroke-opacity="0.18" />
      <path d="M100 12v176M12 100h176" stroke="currentColor" stroke-opacity="0.07" />
      <g :class="{ sweep: animated }">
        <path
          d="M100 100 L100 12 A88 88 0 0 1 162 36 Z"
          fill="currentColor"
          fill-opacity="0.08"
        />
        <path
          d="M100 100 L100 12"
          stroke="currentColor"
          stroke-opacity="0.55"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </g>
      <circle cx="143" cy="61" r="3.2" fill="currentColor" class="blip b1" />
      <circle cx="65" cy="128" r="2.6" fill="currentColor" class="blip b2" />
      <circle cx="121" cy="145" r="2.1" fill="currentColor" class="blip b3" />
      <circle cx="100" cy="100" r="4.2" fill="currentColor" />
    </svg>
  </div>
</template>

<style scoped>
.radar-mark {
  color: var(--primary);
}

.radar-mark svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.sweep {
  transform-box: view-box;
  transform-origin: 100px 100px;
  animation: radar-sweep 7s linear infinite;
}

.blip {
  animation: radar-blip 3.2s ease-in-out infinite;
}

.b1 {
  animation-delay: 0.2s;
}

.b2 {
  animation-delay: 1.1s;
}

.b3 {
  animation-delay: 2s;
}
</style>
