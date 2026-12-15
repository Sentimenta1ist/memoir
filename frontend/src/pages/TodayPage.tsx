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

const CalendarIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <rect x="4" y="5" width="16" height="15" rx="3" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </svg>
)
const ThoughtIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 5h14v10H9l-4 4z" />
  </svg>
)
const LogIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h9l4 4v14H6z" />
    <path d="M9 11h7M9 15h7" />
  </svg>
)

function useFail() {
  const { showToast } = useToastStore()
  return () => showToast('Something went wrong — check the connection')
}

function HabitsRow({ day, habits }: { day: string; habits: Habit[] }) {
  const qc = useQueryClient()
  const fail = useFail()
  const [editing, setEditing] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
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
  const remove = useMutation({
    mutationFn: (h: Habit) => client.delete(`/habits/${h.id}`),
    onMutate: (h) => {
      setConfirmId(null)
      qc.setQueryData<DayResponse>(dayKey(day), (d) => d && { ...d, habits: d.habits.filter((x) => x.id !== h.id) })
    },
    onError: fail,
    onSettled: refresh,
  })
  const add = useMutation({
    mutationFn: (n: string) => client.post('/habits', { name: n }),
    onSuccess: () => setName(''),
    onError: fail,
    onSettled: refresh,
  })
  const submit = () => name.trim() && !add.isPending && add.mutate(name.trim())
  const doneCount = habits.filter((h) => h.done).length
  const showForm = editing || habits.length === 0
  const all = habits.length > 0 && doneCount === habits.length

  return (
    <section className="t-section">
      <div className="t-row-head">
        <span className="t-label">
          Every day
          {habits.length > 0 && <span className={`t-count${all ? ' all' : ''}`}> · {doneCount}/{habits.length}</span>}
        </span>
        {habits.length > 0 && (
          <button className="t-link" onClick={() => { setEditing((v) => !v); setConfirmId(null); setName('') }}>
            {editing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>

      {habits.length > 0 && (
        <div className="h-grid">
          {habits.map((h) => {
            if (editing && confirmId === h.id) {
              return (
                <div key={h.id} className="h-card confirm">
                  <button className="h-yes" onClick={() => remove.mutate(h)} aria-label={`Remove ${h.name}`}>Remove</button>
                  <button className="h-no" onClick={() => setConfirmId(null)}>Keep</button>
                </div>
              )
            }
            return (
              <button
                key={h.id}
                className={`h-card${h.done && !editing ? ' on' : ''}${editing ? ' editing' : ''}`}
                onClick={() => (editing ? setConfirmId(h.id) : toggle.mutate(h))}
                aria-pressed={editing ? undefined : h.done}
                aria-label={editing ? `Remove ${h.name}` : h.name}
              >
                <span className="h-mark" aria-hidden="true">
                  {editing ? '−' : (
                    <svg viewBox="0 0 16 16" width="12" height="12">
                      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="h-name">{h.name}</span>
              </button>
            )
          })}
        </div>
      )}

      {showForm && (
        <form
          className="t-add"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            className="t-add-input"
            value={name}
            placeholder={habits.length === 0 ? 'Daily habit: meditation, workout…' : 'New habit…'}
            aria-label="New daily habit"
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="t-add-btn" disabled={!name.trim() || add.isPending} aria-label="Add habit">
            +
          </button>
        </form>
      )}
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

  const [showDone, setShowDone] = useState(false)
  const tasks = data?.tasks ?? []
  const open = tasks.filter((t) => !t.done)
  const done = tasks.filter((t) => t.done)
  const left = open.length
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
          {open.map((t) => (
            <TaskRow key={t.id} task={t} day={day} onMove={(x) => move.mutate(x)} />
          ))}
        </div>
        {open.length > 6 && <div className="t-fade" aria-hidden="true" />}
      </div>
      {done.length > 0 && (
        <div className="t-done">
          <button className="t-done-toggle" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            Done · {done.length} <span aria-hidden="true">{showDone ? '▲' : '▼'}</span>
          </button>
          {showDone && done.map((t) => <TaskRow key={t.id} task={t} day={day} onMove={(x) => move.mutate(x)} />)}
        </div>
      )}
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
  const open_ = data?.open_thoughts ?? 0

  return (
    <div className="v2 t-page">
      <header className="t-head">
        <button className="t-day-nav" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">
          ‹
        </button>
        <button className="t-head-mid" onClick={() => setDay(today)} aria-label="Back to today">
          {rel && rel !== 'Today' && <span className="t-rel">{rel}</span>}
          <span className="t-date">
            <span className="t-weekday">{weekdayEn(day)}</span> {dayMonthEn(day)}
          </span>
        </button>
        <button className="t-day-nav" onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day">
          ›
        </button>
      </header>

      <HabitsRow day={day} habits={data?.habits ?? []} />

      <Planner day={day} data={data} today={today} />

      <div className="t-dock">
        <ThoughtBar docked />
        <nav className="tab-bar" aria-label="Sections">
          <button className="tab on" aria-current="page" onClick={() => setDay(today)}>
            <CalendarIcon />
            <span>Today</span>
          </button>
          <button className="tab" onClick={() => navigate('/thoughts')}>
            <ThoughtIcon />
            {open_ > 0 && <span className="tab-badge">{open_}</span>}
            <span>Thoughts</span>
          </button>
          <button className="tab" onClick={() => navigate('/log')}>
            <LogIcon />
            <span>Log{entries ? ` · ${entries.streak}d` : ''}</span>
          </button>
          <button className="tab" onClick={() => navigate(day === today ? '/emotions' : `/emotions?d=${day}`)}>
            <span className="tab-dots" aria-label={`Emotion entries this day: ${bases.length}`}>
              {bases.length === 0 && <span className="tab-dot empty" />}
              {bases.slice(0, 4).map((b, i) => (
                <span key={i} className="tab-dot" style={{ background: familyOf(b)?.color ?? '#6e6e74' }} />
              ))}
            </span>
            <span>Эмоции</span>
          </button>
        </nav>
      </div>
    </div>
  )
}
