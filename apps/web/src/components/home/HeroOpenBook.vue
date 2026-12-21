<script setup lang="ts">
import { BookOpen, ChevronRight, Quote } from 'lucide-vue-next';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  AMBIENT_MOTES,
  FLOATING_WORDS,
  HERO_BOOK_QUOTES,
  type HeroBookQuote,
} from '@/constants/hero-quotes';

const ROTATION_INTERVAL_MS = 6500;
const OPEN_DELAY_MS = 140;
const PAGE_FLIP_DURATION_MS = 560;

const props = withDefaults(
  defineProps<{
    libraryName?: string;
  }>(),
  {
    libraryName: 'Perpustakaan Digital',
  },
);

const isBookOpen = ref(false);
const activeQuoteIndex = ref(0);
const isFlipping = ref(false);
const isPaused = ref(false);
const prefersReducedMotion = ref(false);

let openTimer: ReturnType<typeof setTimeout> | null = null;
let flipTimer: ReturnType<typeof setTimeout> | null = null;
let rotationTimer: ReturnType<typeof setInterval> | null = null;

const fallbackQuote: HeroBookQuote = {
  id: 'fallback',
  chapter: 'Hlm. 1',
  text: 'Sebuah buku adalah taman yang dapat dibawa di dalam saku.',
  author: 'Pepatah Klasik',
};

const activeQuote = computed<HeroBookQuote>(
  () => HERO_BOOK_QUOTES[activeQuoteIndex.value] ?? HERO_BOOK_QUOTES[0] ?? fallbackQuote,
);

function clearRotationTimer(): void {
  if (rotationTimer !== null) {
    clearInterval(rotationTimer);
    rotationTimer = null;
  }
}

function startRotationTimer(): void {
  clearRotationTimer();
  if (prefersReducedMotion.value || HERO_BOOK_QUOTES.length <= 1) {
    return;
  }
  rotationTimer = setInterval(() => {
    if (!isPaused.value && isBookOpen.value) {
      goToQuote((activeQuoteIndex.value + 1) % HERO_BOOK_QUOTES.length);
    }
  }, ROTATION_INTERVAL_MS);
}

function triggerPageFlip(): void {
  if (prefersReducedMotion.value) {
    return;
  }
  if (flipTimer !== null) {
    clearTimeout(flipTimer);
  }
  isFlipping.value = true;
  flipTimer = setTimeout(() => {
    isFlipping.value = false;
    flipTimer = null;
  }, PAGE_FLIP_DURATION_MS);
}

function goToQuote(nextIndex: number): void {
  const safeIndex =
    ((nextIndex % HERO_BOOK_QUOTES.length) + HERO_BOOK_QUOTES.length) % HERO_BOOK_QUOTES.length;
  if (safeIndex === activeQuoteIndex.value) {
    return;
  }
  triggerPageFlip();
  activeQuoteIndex.value = safeIndex;
}

function handleNextQuote(): void {
  goToQuote((activeQuoteIndex.value + 1) % HERO_BOOK_QUOTES.length);
  startRotationTimer();
}

function handleSelectQuote(index: number): void {
  goToQuote(index);
  startRotationTimer();
}

function handlePause(): void {
  isPaused.value = true;
}

function handleResume(): void {
  isPaused.value = false;
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  if (prefersReducedMotion.value) {
    isBookOpen.value = true;
    return;
  }

  openTimer = setTimeout(() => {
    isBookOpen.value = true;
    openTimer = null;
    startRotationTimer();
  }, OPEN_DELAY_MS);
});

onBeforeUnmount(() => {
  if (openTimer !== null) {
    clearTimeout(openTimer);
    openTimer = null;
  }
  if (flipTimer !== null) {
    clearTimeout(flipTimer);
    flipTimer = null;
  }
  clearRotationTimer();
});
</script>

<template>
  <div
    :data-book-open="isBookOpen ? 'true' : 'false'"
    class="hero-book-stage w-full max-w-xl min-h-[360px] sm:min-h-[410px] rounded-lg bg-surface-container border border-outline-variant/60 relative overflow-hidden flex flex-col justify-between p-5 sm:p-7 select-none"
    @mouseenter="handlePause"
    @mouseleave="handleResume"
    @focusin="handlePause"
    @focusout="handleResume"
  >
    <!-- Pendar cahaya kertas hangat dari punggung buku -->
    <div
      :class="['hero-book-glow pointer-events-none', isBookOpen ? 'is-open' : '']"
      aria-hidden="true"
    />

    <!-- Lapisan kata-kata literasi melayang -->
    <div
      v-if="isBookOpen"
      class="pointer-events-none absolute inset-x-0 bottom-24 top-4 overflow-hidden"
      aria-hidden="true"
    >
      <span
        v-for="word in FLOATING_WORDS"
        :key="word.id"
        :class="[
          'hero-floating-word absolute bottom-2 font-serif italic text-primary/30 text-sm sm:text-base tracking-wide',
          word.leftClass,
          word.desktopOnly ? 'hidden sm:inline-block' : 'inline-block',
        ]"
        :style="{
          animationDelay: `${String(word.delayMs)}ms`,
          animationDuration: `${String(word.durationMs)}ms`,
        }"
      >
        {{ word.label }}
      </span>

      <span
        v-for="mote in AMBIENT_MOTES"
        :key="mote.id"
        :class="[
          'hero-ambient-mote absolute bottom-4 rounded-full bg-primary/25',
          mote.leftClass,
          mote.sizeClass,
        ]"
        :style="{
          animationDelay: `${String(mote.delayMs)}ms`,
          animationDuration: `${String(mote.durationMs)}ms`,
        }"
      />
    </div>

    <!-- Header tipis di sudut atas -->
    <div class="relative z-10 flex items-center justify-between gap-2 text-on-surface-variant">
      <span class="inline-flex items-center gap-1.5 text-label-sm uppercase tracking-wider">
        <BookOpen class="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
        <span>Kutipan Bacaan</span>
      </span>
      <span class="font-mono text-mono-sm text-primary/85 tabular">
        {{ activeQuote.chapter }}
      </span>
    </div>

    <!-- Kartu kutipan yang muncul dari buku terbuka -->
    <div class="relative z-10 flex-1 flex items-center justify-center py-4 sm:py-5">
      <Transition name="quote-rise" mode="out-in">
        <figure
          v-if="isBookOpen"
          :key="activeQuote.id"
          class="w-full max-w-md bg-surface-container-lowest/90 backdrop-blur-[2px] border border-outline-variant/60 rounded-md px-5 py-4 sm:px-6 sm:py-5 text-center shadow-[0_8px_24px_-16px_rgba(28,28,25,0.22)]"
        >
          <Quote class="w-4 h-4 text-primary/65 mx-auto mb-2" aria-hidden="true" />
          <blockquote
            class="font-serif text-xl sm:text-[23px] leading-snug text-on-surface text-pretty"
          >
            &ldquo;{{ activeQuote.text }}&rdquo;
          </blockquote>
          <figcaption
            class="mt-3 text-label-sm uppercase tracking-widest text-on-surface-variant font-medium"
          >
            — {{ activeQuote.author }}
          </figcaption>
        </figure>
      </Transition>
    </div>

    <!-- Panggung Buku 3D Terbuka (bisa diklik untuk membalik halaman) -->
    <div class="relative z-10 flex flex-col items-center gap-4">
      <button
        type="button"
        aria-label="Balik halaman untuk kutipan berikutnya"
        class="hero-book-scene group cursor-pointer focus-visible:outline-2 focus-visible:outline-primary rounded"
        @click="handleNextQuote"
      >
        <div :class="['hero-book-wrapper', isBookOpen ? 'is-open' : '']">
          <!-- Bayangan alas meja baca -->
          <div class="hero-book-shadow" aria-hidden="true" />

          <!-- Sampul belakang & tumpukan halaman kanan (alas tetap) -->
          <div class="hero-book-right-cover" aria-hidden="true">
            <div class="hero-book-page-stack-right">
              <div class="hero-page-lines">
                <span class="w-4/5" />
                <span class="w-full" />
                <span class="w-3/4" />
                <span class="w-11/12" />
                <span class="w-2/3" />
              </div>
            </div>
          </div>

          <!-- Punggung buku & pita pembatas -->
          <div class="hero-book-spine" aria-hidden="true">
            <div class="hero-book-ribbon" />
          </div>

          <!-- Sampul depan + halaman kiri yang berayun terbuka 3D -->
          <div class="hero-book-front-leaf" aria-hidden="true">
            <!-- Sisi luar sampul (terlihat saat tertutup) -->
            <div class="hero-book-front-face">
              <div class="hero-cover-frame">
                <span class="hero-cover-emblem" />
              </div>
            </div>
            <!-- Sisi dalam halaman kiri (terlihat saat terbuka) -->
            <div class="hero-book-inner-left">
              <div class="hero-page-lines">
                <span class="w-2/3" />
                <span class="w-full" />
                <span class="w-5/6" />
                <span class="w-11/12" />
                <span class="w-3/4" />
              </div>
            </div>
          </div>

          <!-- Lembar halaman tipis yang membalik saat ganti kutipan -->
          <div
            :class="['hero-book-flip-sheet', isFlipping ? 'is-flipping' : '']"
            aria-hidden="true"
          />
        </div>
      </button>

      <!-- Kontrol tipis di bagian bawah -->
      <div class="w-full flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
        <span class="text-label-sm text-on-surface-variant truncate max-w-[160px] sm:max-w-[45%]">
          {{ props.libraryName }}
        </span>

        <div class="flex items-center gap-3">
          <div class="flex items-center gap-1.5" role="tablist" aria-label="Pilih kutipan">
            <button
              v-for="(quote, idx) in HERO_BOOK_QUOTES"
              :key="quote.id"
              type="button"
              role="tab"
              :aria-selected="idx === activeQuoteIndex"
              :aria-label="`Tampilkan kutipan ${String(idx + 1)}`"
              :class="[
                'h-1.5 rounded-full transition-all cursor-pointer',
                idx === activeQuoteIndex
                  ? 'w-5 bg-primary'
                  : 'w-1.5 bg-outline-variant hover:bg-outline',
              ]"
              @click="handleSelectQuote(idx)"
            />
          </div>

          <button
            type="button"
            class="inline-flex items-center gap-1 text-label-sm text-primary hover:text-primary-container font-medium transition-colors cursor-pointer"
            @click="handleNextQuote"
          >
            <span>Kutipan berikutnya</span>
            <ChevronRight class="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hero-book-glow {
  position: absolute;
  left: 50%;
  bottom: 54px;
  width: 340px;
  height: 220px;
  transform: translateX(-50%) scale(0.7);
  border-radius: 9999px;
  background: radial-gradient(
    ellipse at center,
    rgba(136, 44, 21, 0.14) 0%,
    rgba(253, 249, 244, 0.65) 48%,
    rgba(253, 249, 244, 0) 76%
  );
  opacity: 0;
  transition:
    opacity 900ms cubic-bezier(0.2, 0, 0, 1),
    transform 900ms cubic-bezier(0.2, 0, 0, 1);
}

.hero-book-glow.is-open {
  opacity: 1;
  transform: translateX(-50%) scale(1);
}

.hero-book-scene {
  perspective: 1100px;
  padding: 6px 12px 10px;
}

.hero-book-wrapper {
  position: relative;
  width: 112px;
  height: 82px;
  transform-style: preserve-3d;
  transform: rotateX(22deg) translateX(0);
  transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-book-wrapper.is-open {
  transform: rotateX(22deg) translateX(52px);
}

.hero-book-shadow {
  position: absolute;
  left: -96px;
  right: -8px;
  bottom: -10px;
  height: 16px;
  border-radius: 9999px;
  background: radial-gradient(
    ellipse at center,
    rgba(28, 28, 25, 0.18) 0%,
    rgba(28, 28, 25, 0) 72%
  );
  transform: scaleX(0.55) translateX(48px);
  transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-book-wrapper.is-open .hero-book-shadow {
  transform: scaleX(1) translateX(0);
}

.hero-book-right-cover {
  position: absolute;
  inset: 0;
  border-radius: 2px 8px 8px 2px;
  background: var(--color-primary);
  border: 1px solid rgba(28, 28, 25, 0.12);
  padding: 3px 4px 4px 2px;
  box-shadow: 0 6px 14px -8px rgba(28, 28, 25, 0.35);
}

.hero-book-page-stack-right {
  width: 100%;
  height: 100%;
  border-radius: 1px 5px 5px 1px;
  background: linear-gradient(90deg, #ede6dd 0%, #fdf9f4 14%, #ffffff 100%);
  border-right: 2px solid #e6ddd2;
  padding: 12px 12px 10px 14px;
  display: flex;
  align-items: center;
}

.hero-book-spine {
  position: absolute;
  left: -3px;
  top: 0;
  bottom: 0;
  width: 6px;
  border-radius: 2px;
  background: #6c220f;
  transform: translateZ(1px);
}

.hero-book-ribbon {
  position: absolute;
  left: 1px;
  bottom: -14px;
  width: 6px;
  height: 18px;
  background: var(--color-primary-container);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
  opacity: 0;
  transform: translateY(-6px);
  transition:
    opacity 500ms ease-out 550ms,
    transform 500ms ease-out 550ms;
}

.hero-book-wrapper.is-open .hero-book-ribbon {
  opacity: 1;
  transform: translateY(0);
}

.hero-book-front-leaf {
  position: absolute;
  inset: 0;
  transform-origin: left center;
  transform-style: preserve-3d;
  transform: rotateY(0deg);
  transition: transform 850ms cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-book-wrapper.is-open .hero-book-front-leaf {
  transform: rotateY(-164deg);
}

.hero-book-front-face,
.hero-book-inner-left {
  position: absolute;
  inset: 0;
  backface-visibility: hidden;
  border-radius: 2px 8px 8px 2px;
}

.hero-book-front-face {
  background: linear-gradient(135deg, var(--color-primary-container) 0%, var(--color-primary) 100%);
  border: 1px solid rgba(255, 216, 206, 0.25);
  padding: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hero-cover-frame {
  width: 100%;
  height: 100%;
  border: 1px solid rgba(255, 216, 206, 0.45);
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hero-cover-emblem {
  width: 24px;
  height: 24px;
  border: 1.5px solid rgba(255, 216, 206, 0.75);
  border-radius: 9999px;
}

.hero-book-inner-left {
  transform: rotateY(180deg);
  background: var(--color-primary);
  padding: 3px 2px 4px 4px;
  border-radius: 8px 2px 2px 8px;
}

.hero-book-inner-left .hero-page-lines {
  width: 100%;
  height: 100%;
  border-radius: 5px 1px 1px 5px;
  background: linear-gradient(270deg, #ede6dd 0%, #fdf9f4 14%, #ffffff 100%);
  border-left: 2px solid #e6ddd2;
  padding: 12px 14px 10px 12px;
}

.hero-page-lines {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
}

.hero-page-lines span {
  display: block;
  height: 2.5px;
  border-radius: 9999px;
  background: rgba(87, 66, 61, 0.22);
}

.hero-book-flip-sheet {
  position: absolute;
  top: 4px;
  bottom: 5px;
  left: 2px;
  right: 6px;
  border-radius: 1px 5px 5px 1px;
  background: linear-gradient(90deg, #efe7dd 0%, #ffffff 40%, #fdf9f4 100%);
  border: 1px solid rgba(221, 192, 185, 0.65);
  transform-origin: left center;
  opacity: 0;
  pointer-events: none;
}

.hero-book-flip-sheet.is-flipping {
  animation: bookPageFlip 560ms cubic-bezier(0.4, 0, 0.2, 1) forwards;
}

@keyframes bookPageFlip {
  0% {
    opacity: 0.95;
    transform: rotateY(0deg);
  }
  50% {
    opacity: 1;
    transform: rotateY(-90deg);
  }
  100% {
    opacity: 0;
    transform: rotateY(-165deg);
  }
}

.hero-floating-word {
  opacity: 0;
  animation-name: floatWordUp;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

@keyframes floatWordUp {
  0% {
    opacity: 0;
    transform: translate3d(0, 12px, 0) scale(0.92);
  }
  18% {
    opacity: 0.72;
  }
  72% {
    opacity: 0.45;
  }
  100% {
    opacity: 0;
    transform: translate3d(6px, -210px, 0) scale(1.04);
  }
}

.hero-ambient-mote {
  opacity: 0;
  animation-name: floatMoteUp;
  animation-timing-function: ease-out;
  animation-iteration-count: infinite;
}

@keyframes floatMoteUp {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0) scale(0.6);
  }
  25% {
    opacity: 0.85;
  }
  80% {
    opacity: 0.35;
  }
  100% {
    opacity: 0;
    transform: translate3d(-8px, -195px, 0) scale(1.1);
  }
}

.quote-rise-enter-active {
  transition:
    opacity 460ms cubic-bezier(0.2, 0, 0, 1),
    transform 460ms cubic-bezier(0.2, 0, 0, 1);
}

.quote-rise-leave-active {
  transition:
    opacity 260ms cubic-bezier(0.3, 0, 1, 1),
    transform 260ms cubic-bezier(0.3, 0, 1, 1);
}

.quote-rise-enter-from {
  opacity: 0;
  transform: translateY(14px);
}

.quote-rise-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

@media (prefers-reduced-motion: reduce) {
  .hero-floating-word,
  .hero-ambient-mote,
  .hero-book-flip-sheet {
    animation: none !important;
    display: none;
  }

  .hero-book-wrapper,
  .hero-book-front-leaf,
  .hero-book-shadow,
  .hero-book-ribbon,
  .hero-book-glow {
    transition: none !important;
  }
}
</style>
