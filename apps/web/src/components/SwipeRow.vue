<script setup lang="ts">
import { ref } from 'vue';

const props = withDefaults(
  defineProps<{
    actionsWidth?: number;
    disabled?: boolean;
  }>(),
  { actionsWidth: 184, disabled: false },
);

const offset = ref(0);
const open = ref(false);
const dragging = ref(false);

let startX = 0;
let startY = 0;
let startOffset = 0;
let tracking = false;
let horizontal = false;
let suppressClick = false;

function clamp(value: number): number {
  return Math.max(-props.actionsWidth, Math.min(0, value));
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  startX = event.clientX;
  startY = event.clientY;
  startOffset = offset.value;
  tracking = true;
  horizontal = false;
}

function onPointerMove(event: PointerEvent): void {
  if (!tracking) return;

  const dx = event.clientX - startX;
  const dy = event.clientY - startY;

  if (!horizontal) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dx) <= Math.abs(dy) * 1.1) {
      tracking = false;
      return;
    }
    horizontal = true;
    dragging.value = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  offset.value = clamp(startOffset + dx);
}

function onPointerUp(): void {
  if (!tracking) return;
  tracking = false;
  if (!horizontal) return;

  suppressClick = true;
  dragging.value = false;
  open.value = offset.value < -props.actionsWidth / 2;
  offset.value = open.value ? -props.actionsWidth : 0;
  horizontal = false;
}

function close(): void {
  open.value = false;
  offset.value = 0;
}

function onClickCapture(event: MouseEvent): void {
  if (suppressClick) {
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
    return;
  }
  if (!open.value) return;
  event.preventDefault();
  event.stopPropagation();
  close();
}

defineExpose({ close });
</script>

<template>
  <div class="swipe-row">
    <div class="swipe-actions" :style="{ width: `${actionsWidth}px` }">
      <slot name="actions" :close="close" />
    </div>

    <div
      class="swipe-content"
      :style="{
        transform: `translate3d(${offset}px, 0, 0)`,
        transition: dragging ? 'none' : 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
      }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @click.capture="onClickCapture"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.swipe-row {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  background: #eef1f5;
}

.swipe-actions {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding: 0 8px;
  background: #eef1f5;
}

.swipe-content {
  position: relative;
  z-index: 1;
  touch-action: pan-y;
  will-change: transform;
  user-select: none;
}
</style>
