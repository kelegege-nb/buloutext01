<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    name: string;
    size?: number;
    stroke?: number;
  }>(),
  { size: 20, stroke: 1.8 },
);

const ICONS: Record<string, string[]> = {
  check: ['M4 12.5l5 5L20 6.5'],
  'check-circle': ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M8 12.4l2.6 2.6L16 9.6'],
  bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
  'bell-off': ['M3 3l18 18', 'M18 8a6 6 0 0 0-9.3-5.1', 'M6 9c0 6-3 5.5-3 8h13', 'M10 21h4'],
  camera: [
    'M4 7h3l1.6-2h6.8L17 7h3v12H4V7z',
    'M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  ],
  mic: [
    'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z',
    'M5 11a7 7 0 0 0 14 0',
    'M12 18v3',
  ],
  send: ['M4 12l16-8-6 16-2.5-6.5L4 12z'],
  plus: ['M12 5v14', 'M5 12h14'],
  'chevron-down': ['M6 9l6 6 6-6'],
  'chevron-right': ['M9 6l6 6-6 6'],
  'arrow-left': ['M19 12H5', 'M11 18l-6-6 6-6'],
  refresh: [
    'M20 11a8 8 0 0 0-14-5L4 8',
    'M4 4v4h4',
    'M4 13a8 8 0 0 0 14 5l2-2',
    'M20 20v-4h-4',
  ],
  flag: ['M5 21V4', 'M5 4h11l-2 4 2 4H5'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
  edit: ['M4 20h4L20 8l-4-4L4 16v4z', 'M13 5l4 4'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  users: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],
  book: ['M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2V5z', 'M4 17h16', 'M8 7h8'],
  chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  settings: [
    'M4 6h5',
    'M15 6h5',
    'M11 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'M4 12h10',
    'M20 12h0',
    'M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'M4 18h4',
    'M14 18h6',
    'M8 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  ],
  'wifi-off': [
    'M2 2l20 20',
    'M8.5 8.5a10 10 0 0 1 11 1',
    'M5 12.5a10 10 0 0 1 5-2.5',
    'M8.5 16a5 5 0 0 1 7 0',
    'M12 20h.01',
  ],
  'cloud-off': [
    'M3 3l18 18',
    'M18 18H7a4 4 0 0 1-1-7.9',
    'M8.5 5.5A5 5 0 0 1 17 8a4 4 0 0 1 2.9 6.2',
  ],
  x: ['M6 6l12 12', 'M18 6L6 18'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  pin: [
    'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z',
    'M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  ],
  spark: ['M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3z'],
  history: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5', 'M12 7v5l3 2'],
  alert: [
    'M10.3 3.9L2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    'M12 9v4',
    'M12 17h.01',
  ],
  share: [
    'M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7',
    'M16 6l-4-4-4 4',
    'M12 2v13',
  ],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 21h16'],
  image: ['M4 5h16v14H4z', 'M4 15l5-5 4 4 3-3 4 4', 'M9 9h.01'],
  scan: ['M4 8V4h4', 'M16 4h4v4', 'M20 16v4h-4', 'M8 20H4v-4', 'M8 12h8'],
  loader: ['M12 3a9 9 0 1 0 9 9'],
  calendar: ['M4 5h16v16H4z', 'M8 3v4', 'M16 3v4', 'M4 10h16'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  radar: [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
    'M12 12l6-6',
    'M12 12h.01',
  ],
  archive: ['M3 5h18v4H3z', 'M5 9v11h14V9', 'M9 13h6'],
  key: [
    'M14 7a4 4 0 1 1-3.5 5.9L4 19v2h3v-3h3v-3h1.5',
    'M16 7h.01',
  ],
};

const paths = computed(() => ICONS[props.name] ?? ICONS.spark);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(path, index) in paths" :key="index" :d="path" />
  </svg>
</template>
