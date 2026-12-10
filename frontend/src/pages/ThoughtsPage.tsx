import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import client from '../api/client'
import { useToastStore } from '../store/toastStore'
import ThoughtBar from '../components/ThoughtBar'
import { dayMonthEn, localDay, relativeDay, weekdayEn } from '../utils/day'
import type { Thought } from '../types'

function ThoughtItem({ t }: { t: Thought }) {
  const qc = useQueryClient()
  const { showToast } = useToastStore()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(t.text)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['thoughts'] })
    qc.invalidateQueries({ queryKey: ['day'] })
  }
  const fail = () => showToast('Something went wrong — check the connection')

  const patch = useMutation({
    mutationFn: (body: Partial<Thought>) => client.patch(`/thoughts/${t.id}`, body),
    onSuccess: (_r, body) => body.done !== undefined && showToast(body.done ? 'Marked as processed' : 'Back to inbox'),
    onError: fail,
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: () => client.delete(`/thoughts/${t.id}`), onError: fail, onSettled: refresh })

  const commit = () => {
    setEditing(false)
    const v = text.trim()
    if (v && v !== t.text) patch.mutate({ text: v })
    else setText(t.text)
  }

  return (
    <li className={`th-item${t.done ? ' done' : ''}`}>
      <button
        className={`t-check${t.done ? ' on' : ''}`}
        onClick={() => patch.mutate({ done: !t.done })}
        aria-label={t.done ? 'Move back to inbox' : 'Mark as processed'}
      >
        {t.done ? '✓' : ''}
      </button>
      {editing ? (
        <textarea
          autoFocus
          className="th-edit"
          value={text}
          aria-label="Edit thought"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <button className="th-text" onClick={() => setEditing(true)}>
          {t.text}
        </button>
      )}
      <button
        className="th-del"
        aria-label="Delete thought"
        onClick={() => confirm('Delete this thought?') && remove.mutate()}
      >
        ×
      </button>
    </li>
  )
}

export default function ThoughtsPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<'open' | 'done'>('open')
  const today = localDay()

  const { data, isLoading } = useQuery<Thought[]>({
    queryKey: ['thoughts', 'inbox', tab],
    queryFn: () => client.get<Thought[]>(`/thoughts?done=${tab === 'done'}`).then((r) => r.data),
  })

  const groups: [string, Thought[]][] = []
  for (const t of data ?? []) {
    const last = groups[groups.length - 1]
    if (last && last[0] === t.date) last[1].push(t)
    else groups.push([t.date, [t]])
  }

  return (
    <div className="v2 th-page">
      <div className="e-top">
        <button className="v2-back" onClick={() => navigate('/')}>
          ← Today
        </button>
      </div>
      <div className="e-title-row">
        <h1 className="v2-h1">Thoughts</h1>
        <div className="t-seg" role="tablist">
          <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>
            Inbox
          </button>
          <button role="tab" aria-selected={tab === 'done'} className={tab === 'done' ? 'on' : ''} onClick={() => setTab('done')}>
            Processed
          </button>
        </div>
      </div>
      <p className="v2-muted th-hint">
        {tab === 'open'
          ? 'Ideas and notes to sort out or use later. Tick one when it is handled. Every thought also shows up in its day log.'
          : 'Handled thoughts. Tick again to move one back to the inbox.'}
      </p>

      {isLoading && <p className="v2-muted">Loading…</p>}
      {data && data.length === 0 && (
        <p className="v2-muted th-empty">{tab === 'open' ? 'Inbox is empty' : 'Nothing processed yet'}</p>
      )}

      {groups.map(([date, items]) => {
        const rel = relativeDay(date, today)
        return (
          <section key={date} className="e-day">
            <div className="e-day-head">
              {weekdayEn(date)}, {dayMonthEn(date)}
              {rel && <span className="v2-muted"> · {rel.toLowerCase()}</span>}
            </div>
            <ul className="th-list">
              {items.map((t) => (
                <ThoughtItem key={t.id} t={t} />
              ))}
            </ul>
          </section>
        )
      })}

      <ThoughtBar toast="Saved" />
    </div>
  )
}
