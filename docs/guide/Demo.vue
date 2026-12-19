<script>
export default {
  data() {
    return {
      replies: [
        'To cancel, contact our support team and they will process it within 5 business days.',
        'Cancellation takes effect at the end of your current billing cycle. [kb:cancellation]',
        'You can cancel your subscription anytime from Settings > Billing. [kb:cancellation]',
      ],
      corrected: [
        'Go to Settings > Billing and select Cancel subscription.',
        'Cancel in Settings > Billing. Your subscription ends after the current billing cycle. [kb:cancellation]',
      ],
      fixed: [false, false],
    }
  },
  computed: {
    attempts() {
      return this.replies.map((reply, i) => {
        const text = this.fixed[i] ? this.corrected[i] : reply
        return { text, pass: /Settings > Billing/i.test(text) }
      })
    },
    passed() { return this.attempts.filter(a => a.pass).length },
  },
}
</script>

<template>
  <section class="exercise" aria-label="Cancellation demo">
    <header>
      <div aria-live="polite" aria-atomic="true">
        <strong :class="passed >= 2 ? 'ok' : 'miss'">{{ passed >= 2 ? 'Pass' : 'Fail' }} · {{ passed }}/3</strong>
        <span>At least 2 of 3 must pass</span>
      </div>
      <button type="button" :disabled="!fixed.some(Boolean)" @click="fixed = [false, false]">Reset</button>
    </header>
    <div v-for="(item, index) in attempts" :key="index" class="attempt">
      <b>Attempt {{ index + 1 }}</b>
      <p>{{ item.text }}</p>
      <div class="checks">
        <span class="ok">✓ Lookup</span>
        <span :class="item.pass ? 'ok' : 'miss'">{{ item.pass ? '✓ Included steps' : '✗ Missing steps' }}</span>
        <button v-if="index < 2" type="button" :aria-label="(fixed[index] ? 'Undo fix for attempt ' : 'Fix reply for attempt ') + (index + 1)"
          @click="fixed[index] = !fixed[index]">{{ fixed[index] ? 'Undo fix' : 'Fix reply' }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.exercise { border: 1px solid var(--vp-c-divider); border-radius: 14px; overflow: hidden; }
header, .checks { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; }
header, .attempt { padding: 18px 22px; }
header { background: var(--vp-c-bg-soft); }
strong { display: block; font-size: 1.35rem; }
span, button, b { font-size: 0.875rem; }
header span { color: var(--vp-c-text-2); }
.attempt { border-top: 1px solid var(--vp-c-divider); }
.attempt p { margin: 6px 0 12px; overflow-wrap: anywhere; }
.ok { color: var(--vp-c-green-1); }
.miss { color: var(--vp-c-red-1); }
button { margin-left: auto; border-radius: 8px; padding: 6px 14px; font-weight: 600; background: var(--vp-button-brand-bg); color: var(--vp-button-brand-text); }
button:enabled:hover { background: var(--vp-button-brand-hover-bg); }
button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
button:disabled { opacity: .55; cursor: default; }
</style>
