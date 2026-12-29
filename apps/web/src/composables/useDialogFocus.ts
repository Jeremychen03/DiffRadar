import { nextTick, onUnmounted, watch, type Ref } from 'vue'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

/**
 * WAI-ARIA dialog focus manager:
 * - Moves keyboard focus into the dialog on open
 * - Traps Tab / Shift+Tab inside the dialog while open
 * - Restores focus back to the trigger element on close
 */
export function useDialogFocus(
  containerRef: Ref<HTMLElement | null>,
  isOpen: () => boolean,
) {
  let previousOpener: HTMLElement | null = null

  function getFocusable(): HTMLElement[] {
    const root = containerRef.value
    if (!root) return []
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    )
  }

  function handleTabTrap(event: KeyboardEvent) {
    if (!isOpen() || event.key !== 'Tab') return
    const items = getFocusable()
    if (items.length === 0) return

    const first = items[0]!
    const last = items[items.length - 1]!
    const active = document.activeElement as HTMLElement | null

    if (event.shiftKey) {
      if (!active || active === first || !containerRef.value?.contains(active)) {
        event.preventDefault()
        last.focus()
      }
    } else {
      if (!active || active === last || !containerRef.value?.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  watch(
    isOpen,
    async (open) => {
      if (typeof document === 'undefined') return
      if (open) {
        previousOpener = document.activeElement as HTMLElement | null
        document.addEventListener('keydown', handleTabTrap)
        await nextTick()
        const items = getFocusable()
        const firstInteractive =
          items.find((el) => el.hasAttribute('data-autofocus')) ??
          items.find((el) => el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') ??
          items.find((el) => !el.getAttribute('aria-label')?.toLowerCase().includes('close')) ??
          items[0] ??
          containerRef.value
        firstInteractive?.focus()
      } else {
        document.removeEventListener('keydown', handleTabTrap)
        const opener = previousOpener
        previousOpener = null
        if (opener && typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            if (!isOpen() && document.contains(opener)) {
              const active = document.activeElement
              // Restore opener focus only if another dialog/input has not intentionally taken focus
              if (!active || active === document.body || active === document.documentElement) {
                opener.focus()
              }
            }
          })
        }
      }
    },
    { immediate: true },
  )

  onUnmounted(() => {
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleTabTrap)
    }
  })
}
