import { useCallback, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import client from '../api/client'
import { useToastStore } from '../store/toastStore'
import { useDictation } from '../hooks/useDictation'
import { localDay } from '../utils/day'

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  )
}

const DRAFT_KEY = 'memoir:thought-draft'

/** Fixed bottom input: a thought goes to the Thoughts inbox and today's log. Voice via Web Speech. */
export default function ThoughtBar({ toast = 'Saved to Thoughts', docked = false }: { toast?: string; docked?: boolean }) {
  const qc = useQueryClient()
  const { showToast } = useToastStore()
  // Draft survives a reload or a failed send (no network in the metro)
  const [text, setTextState] = useState(() => localStorage.getItem(DRAFT_KEY) ?? '')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const setText = useCallback((v: string | ((p: string) => string)) => {
    setTextState((prev) => {
      const next = typeof v === 'function' ? v(prev) : v
      if (next) localStorage.setItem(DRAFT_KEY, next)
      else localStorage.removeItem(DRAFT_KEY)
      return next
    })
  }, [])

  const save = useMutation({
    mutationFn: (t: string) => client.post('/thoughts', { date: localDay(), text: t }),
    onSuccess: () => {
      setText('')
      showToast(toast)
      qc.invalidateQueries({ queryKey: ['day'] })
      qc.invalidateQueries({ queryKey: ['thoughts'] })
    },
    onError: () => showToast('Not saved — kept as a draft, try again'),
  })

  const onText = useCallback((t: string) => setText((prev) => (prev ? prev + ' ' : '') + t), [setText])
  const onUnavailable = useCallback(() => {
    showToast('Voice is not available here — use the keyboard mic')
    inputRef.current?.focus()
  }, [showToast])
  const dictation = useDictation(onText, onUnavailable)

  const value = dictation.interim ? `${text}${text ? ' ' : ''}${dictation.interim}` : text

  return (
    <div className={`t-thought-bar${docked ? ' docked' : ''}`}>
      <form
        className="t-thought"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) save.mutate(text.trim())
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          className="t-thought-input"
          value={value}
          placeholder={dictation.listening ? 'Listening…' : 'A thought…'}
          aria-label="Thought"
          onChange={(e) => setText(e.target.value)}
        />
        {text.trim() && !dictation.listening ? (
          <button type="submit" className="t-mic" aria-label="Save thought" disabled={save.isPending}>
            ↑
          </button>
        ) : (
          <button
            type="button"
            className={`t-mic${dictation.listening ? ' rec' : ''}`}
            aria-label={dictation.listening ? 'Stop recording' : 'Dictate'}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
          >
            {dictation.listening ? <span className="t-rec-dot" /> : <MicIcon />}
          </button>
        )}
      </form>
    </div>
  )
}
