import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import client from '../api/client'
import { useToastStore } from '../store/toastStore'
import ThoughtBar from '../components/ThoughtBar'
import { dayMonthEn, localDay, relativeDay, shiftDay, weekdayEn } from '../utils/day'
import { familyOf } from '../utils/emotions'
import type { DayResponse, EntryListResponse, Habit, Task } from '../types'

const dayKey = (day: string) => ['day', day]
const fetchDay = (day: string) => client.get<DayResponse>(`/day?date=${day}`).then((r) => r.data)

function useFail() {
  const { showToast } = useToastStore()
  return () => showToast('Something went wrong — check the connection')
}

function HabitsRow({ day, habits }: { day: string; habits: Habit[] }) {
  const qc = useQueryClient()
  const fail = useFail()
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['day'] })

  const toggle = useMutation({
    mutationFn: (h: Habit) => client.put(`/habits/${h.id}/check`, { date: day, done: !h.done }),
    onMutate: (h) => {
      qc.setQueryData<DayResponse>(dayKey(day), (d) =>
        d && { ...d, habits: d.habits.map((x) => (x.id === h.id ? { ...x, done: !x.done } : x)) }
      )
    },
    onError: fail,
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: (h: Habit) => client.delete(`/habits/${h.id}`), onError: fail, onSettled: refresh })
  const add = useMutation({
    mutationFn: (n: string) => client.post('/habits', { name: n }),
    onSuccess: () => {
      setName('')
      setAdding(false)
    },
    onError: fail,
    onSettled: refresh,
  })
  const submit = () => name.trim() && add.mutate(name.trim())

  return (
    <section className="t-section">
      <div className="t-row-head">
        <span className="t-label">Every day</span>
        <button className="t-link" onClick={() => { setEditing((v) => !v); setAdding(false) }}>
          {editing ? 'done' : 'edit'}
        </button>
      </div>
      <div className="t-habits">
        {habits.map((h) => (
          <button
            key={h.id}
            className={`t-habit${h.done && !editing ? ' on' : ''}`}
            onClick={() => (editing ? confirm(`Remove “${h.name}”?`) && remove.mutate(h) : toggle.mutate(h))}
          >
            {h.name}
            {editing && <span className="t-habit-x" aria-hidden="true">×</span>}
          </button>
        ))}
        {adding ? (
          <form
            className="t-habit-form"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <input
              autoFocus
              className="t-habit-input"
              value={name}
              placeholder="e.g. meditation"
              aria-label="New daily habit"
              enterKeyHint="done"
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className="t-habit add-ok" disabled={!name.trim() || add.isPending}>
              Add
            </button>
            <button type="button" className="t-habit-cancel" onClick={() => { setAdding(false); setName('') }} aria-label="Cancel">
              ×
            </button>
          </form>
        ) : (
          <button className="t-habit add" onClick={() => { setAdding(true); setEditing(false) }}>
            + {habits.length === 0 ? 'meditation, workout…' : 'habit'}
          </button>
        )}
      </div>
    </section>
  )
}

function TaskRow({ task, day, onMove }: { task: Task; day: string; onMove: (t: Task) => void }) {
  const qc = useQueryClient()
  const fail = useFail()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(task.text)
  const refresh = () => qc.invalidateQueries({ queryKey: ['day'] })
  const patch = useMutation({
    mutationFn: (body: Partial<Task>) => client.patch(`/tasks/${task.id}`, body),
    onMutate: (body) => {
      qc.setQueryData<DayResponse>(dayKey(day), (d) =>
        d && { ...d, tasks: d.tasks.map((x) => (x.id === task.id ? { ...x, ...body } : x)) }
      )
    },
    onError: fail,
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: () => client.delete(`/tasks/${task.id}`), onError: fail, onSettled: refresh })

  const commit = () => {
    setEditing(false)
    const t = text.trim()
    if (!t) remove.mutate()
    else if (t !== task.text) patch.mutate({ text: t })
  }

  return (
    <div className="t-task">
      <button
        className={`t-check${task.done ? ' on' : ''}`}
        onClick={() => patch.mutate({ done: !task.done })}
        aria-label={task.done ? 'Mark as not done' : 'Mark as done'}
      >
        {task.done ? '✓' : ''}
      </button>
      {editing ? (
        <input
          autoFocus
          className="t-task-input"
          value={text}
          aria-label="Task text"
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      ) : (
        <button className={`t-task-text${task.done ? ' done' : ''}`} onClick={() => setEditing(true)}>
          {task.text}
          {task.moved_count >= 2 && <span className="t-moved"> ↻{task.moved_count}</span>}
        </button>
      )}
      {!task.done && (
        <button className="t-move" onClick={() => onMove(task)} aria-label="Move to the next day">
          →
        </button>
      )}
    </div>
  )
}

function Planner({ day, data, today }: { day: string; data: DayResponse | undefined; today: string }) {
  const qc = useQueryClient()
  const fail = useFail()
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const next = shiftDay(day, 1)
  const refresh = () => qc.invalidateQueries({ queryKey: ['day'] })

  const add = useMutation({
    mutationFn: (t: string) => client.post<Task>('/tasks', { date: day, text: t }).then((r) => r.data),
    onSuccess: (task) => {
      setText('')
      qc.setQueryData<DayResponse>(dayKey(day), (d) => d && { ...d, tasks: [...d.tasks, task] })
      inputRef.current?.focus()
    },
    onError: fail,
    onSettled: refresh,
  })
  const move = useMutation({
    mutationFn: (t: Task) => client.patch(`/tasks/${t.id}`, { date: next }),
    onMutate: (t) => {
      qc.setQueryData<DayResponse>(dayKey(day), (d) => d && { ...d, tasks: d.tasks.filter((x) => x.id !== t.id) })
    },
    onError: fail,
    onSettled: refresh,
  })
  const carry = useMutation({
    mutationFn: () => client.post('/tasks/carry-over', { from_date: day, to_date: next }),
    onError: fail,
    onSettled: refresh,
  })

  const tasks = data?.tasks ?? []
  const left = tasks.filter((t) => !t.done).length
  const submit = () => text.trim() && !add.isPending && add.mutate(text.trim())

  return (
    <section className="t-section">
      <div className="t-row-head">
        <span className="t-label">Plan{tasks.length ? ` · ${left} left` : ''}</span>
        {day <= today && left > 0 && (
          <button className="t-carry" onClick={() => carry.mutate()} disabled={carry.isPending}>
            Unfinished → {day === today ? 'tomorrow' : 'next day'}
          </button>
        )}
      </div>

      <form
        className="t-add"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          ref={inputRef}
          className="t-add-input"
          value={text}
          placeholder="Add a task…"
          aria-label="New task"
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="t-add-btn" disabled={!text.trim() || add.isPending} aria-label="Add task">
          +
        </button>
      </form>

      <div className="t-tasks-wrap">
        <div className="t-tasks">
          {data && tasks.length === 0 && <p className="t-empty">Nothing planned</p>}
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} day={day} onMove={(x) => move.mutate(x)} />
          ))}
        </div>
        {tasks.length > 5 && <div className="t-fade" aria-hidden="true" />}
      </div>
    </section>
  )
}

export default function TodayPage() {
  const navigate = useNavigate()
  const today = localDay()
  const [params, setParams] = useSearchParams()
  const day = params.get('d') ?? today
  const setDay = (d: string) => setParams(d === today ? {} : { d }, { replace: true })
  const rel = relativeDay(day, today)

  const { data } = useQuery<DayResponse>({ queryKey: dayKey(day), queryFn: () => fetchDay(day) })
  const { data: entries } = useQuery<EntryListResponse>({
    queryKey: ['entries'],
    queryFn: () => client.get<EntryListResponse>('/entries?page=1&limit=500').then((r) => r.data),
  })

  const bases = data?.emotion_bases ?? []
  const open = data?.open_thoughts ?? 0

  return (
    <div className="v2 t-page">
      <header className="t-head">
        <button className="t-day-nav" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">
          ‹
        </button>
        <button className="t-head-mid" onClick={() => setDay(today)} aria-label="Back to today">
          <span className={`t-weekday${rel && rel !== 'Today' ? ' rel' : ''}`}>
            {rel && rel !== 'Today' ? `${rel} · ${weekdayEn(day)}` : weekdayEn(day)}
          </span>
          <span className="t-date">{dayMonthEn(day)}</span>
        </button>
        <button className="t-day-nav" onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day">
          ›
        </button>
      </header>

      <HabitsRow day={day} habits={data?.habits ?? []} />

      <Planner day={day} data={data} today={today} />

      <nav className="t-links">
        <button className="t-tile" onClick={() => navigate('/thoughts')}>
          <span>Thoughts</span>
          <span className="t-tile-meta">{open > 0 ? open : ''}</span>
        </button>
        <button className="t-tile" onClick={() => navigate('/log')}>
          <span>Day log</span>
          <span className="t-tile-meta">{entries ? `${entries.streak}d` : ''}</span>
        </button>
        <button className="t-tile wide" onClick={() => navigate('/emotions')}>
          <span>Эмоции</span>
          <span className="t-dots" aria-label={`Entries this day: ${bases.length}`}>
            {bases.length === 0 && <span className="t-tile-meta">+</span>}
            {bases.slice(0, 6).map((b, i) => (
              <span key={i} className="t-dot" style={{ background: familyOf(b)?.color ?? '#6e6e74' }} />
            ))}
          </span>
        </button>
      </nav>

      <ThoughtBar />
    </div>
  )
}
