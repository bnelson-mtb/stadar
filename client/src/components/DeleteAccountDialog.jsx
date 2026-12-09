import { useEffect, useId, useRef } from 'react'
import {
  getFocusRestoreTarget,
  getFocusTrapTarget,
} from '@stadar/shared/utils/eventDetailState.js'
import { DELETE_ACCOUNT_CONFIRM } from '@stadar/shared/copy/profileCopy.js'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

// Confirms deleting the account. Same focus trap, Escape and focus-restore
// behaviour as UnsaveConfirmDialog. Cancel gets focus first, and the dialog
// can't be dismissed while the deletion is in flight.
function DeleteAccountDialog({ open, deleting, focusFallbackRef, onCancel, onConfirm }) {
  const dialogRef = useRef(null)
  const cancelButtonRef = useRef(null)
  const onCancelRef = useRef(onCancel)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    onCancelRef.current = deleting ? () => {} : onCancel
  }, [onCancel, deleting])

  useEffect(() => {
    if (!open) return undefined

    const previouslyActiveElement = document.activeElement
    const fallbackElement = focusFallbackRef?.current

    function handleKeyDown(keyEvent) {
      if (keyEvent.key === 'Escape') {
        onCancelRef.current()
        return
      }
      if (keyEvent.key === 'Tab') {
        const focusableElements = Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [])
        const focusTarget = getFocusTrapTarget(focusableElements, document.activeElement, keyEvent.shiftKey)
        if (focusTarget) {
          keyEvent.preventDefault()
          focusTarget.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    cancelButtonRef.current?.focus()

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      getFocusRestoreTarget(previouslyActiveElement, fallbackElement)?.focus()
    }
  }, [focusFallbackRef, open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={clickEvent => {
        if (clickEvent.target === clickEvent.currentTarget) onCancelRef.current()
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-[18px] border border-white/[.08] bg-night-900 p-6 shadow-2xl"
      >
        <h2 id={titleId} className="font-display text-[22px] uppercase leading-none text-white">
          {DELETE_ACCOUNT_CONFIRM.title}
        </h2>
        <p id={descriptionId} className="mt-3 text-sm leading-relaxed text-ink-400">
          {DELETE_ACCOUNT_CONFIRM.body}
        </p>

        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="cursor-pointer rounded-xl border border-white/10 bg-white/[.06] px-4 py-2.5 text-sm font-semibold text-ink-100 transition-colors duration-150 hover:bg-white/10 hover:text-white disabled:cursor-default disabled:opacity-50"
          >
            {DELETE_ACCOUNT_CONFIRM.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            aria-busy={deleting}
            className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:cursor-default disabled:opacity-60"
          >
            {deleting ? 'Deleting…' : DELETE_ACCOUNT_CONFIRM.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}

export default DeleteAccountDialog
