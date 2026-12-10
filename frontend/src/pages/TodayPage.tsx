import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import client from '../api/client'
import { useToastStore } from '../store/toastStore'
import { useDictation } from '../hooks/useDictation'
import { capitalize, dayMonthRu, localDay, shiftDay, weekdayRu } from '../utils/day'
import { familyOf } from '../utils/emotions'
import type { DayResponse, EntryListResponse, Habit, Task } from '../types'

function MicIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
    </svg>
  )
}

function HabitsRow({ day, habits }: { day: string; habits: Habit[] }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: ['day', day] })

  const toggle = useMutation({
    mutationFn: (h: Habit) => client.put(`/habits/${h.id}/check`, { date: day, done: !h.done }),
    onMutate: (h) => {
      qc.setQueryData<DayResponse>(['day', day], (d) =>
        d && { ...d, habits: d.habits.map((x) => (x.id === h.id ? { ...x, done: !x.done } : x)) }
      )
    },
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: (h: Habit) => client.delete(`/habits/${h.id}`), onSettled: refresh })
  const add = useMutation({
    mutationFn: (n: string) => client.post('/habits', { name: n }),
    onSuccess: () => {
      setName('')
      setAdding(false)
    },
    onSettled: refresh,
  })

  return (
    <section className="t-section">
      <div className="t-row-head">
        <span className="t-label">Каждый день</span>
        <button className="t-link" onClick={() => { setEditing((v) => !v); setAdding(false) }}>
          {editing ? 'готово' : 'изменить'}
        </button>
      </div>
      <div className="t-habits">
        {habits.map((h) => (
          <button
            key={h.id}
            className={`t-habit${h.done && !editing ? ' on' : ''}`}
            onClick={() => (editing ? confirm(`Убрать «${h.name}»?`) && remove.mutate(h) : toggle.mutate(h))}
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
              if (name.trim()) add.mutate(name.trim())
            }}
          >
            <input
              autoFocus
              className="t-habit-input"
              value={name}
              placeholder="например, зарядка"
              aria-label="Новое ежедневное"
              onChange={(e) => setName(e.target.value)}
              onBlur={() => !name.trim() && setAdding(false)}
            />
          </form>
        ) : (
          <button className="t-habit add" onClick={() => setAdding(true)} aria-label="Добавить ежедневное">
            +{habits.length === 0 ? ' медитация, зарядка…' : ''}
          </button>
        )}
      </div>
    </section>
  )
}

function TaskRow({ task, day, onMove }: { task: Task; day: string; onMove: (t: Task) => void }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(task.text)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['day', day] })
  }
  const patch = useMutation({
    mutationFn: (body: Partial<Task>) => client.patch(`/tasks/${task.id}`, body),
    onMutate: (body) => {
      qc.setQueryData<DayResponse>(['day', day], (d) =>
        d && { ...d, tasks: d.tasks.map((x) => (x.id === task.id ? { ...x, ...body } : x)) }
      )
    },
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: () => client.delete(`/tasks/${task.id}`), onSettled: refresh })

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
        aria-label={task.done ? 'Снять отметку' : 'Отметить'}
      >
        {task.done ? '✓' : ''}
      </button>
      {editing ? (
        <input
          autoFocus
          className="t-task-input"
          value={text}
          aria-label="Текст дела"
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
        <button className="t-move" onClick={() => onMove(task)} aria-label="Перенести на следующий день">
          →
        </button>
      )}
    </div>
  )
}

function Planner({ today }: { today: string }) {
  const qc = useQueryClient()
  const [day, setDay] = useState(today)
  const [text, setText] = useState('')
  const isToday = day === today
  const next = shiftDay(day, 1)

  const { data } = useQuery<DayResponse>({
    queryKey: ['day', day],
    queryFn: () => client.get<DayResponse>(`/day?date=${day}`).then((r) => r.data),
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['day', day] })
    qc.invalidateQueries({ queryKey: ['day', next] })
  }

  const add = useMutation({
    mutationFn: (t: string) => client.post('/tasks', { date: day, text: t }),
    onSuccess: () => setText(''),
    onSettled: refresh,
  })
  const move = useMutation({
    mutationFn: (t: Task) => client.patch(`/tasks/${t.id}`, { date: next }),
    onMutate: (t) => {
      qc.setQueryData<DayResponse>(['day', day], (d) => d && { ...d, tasks: d.tasks.filter((x) => x.id !== t.id) })
    },
    onSettled: refresh,
  })
  const carry = useMutation({
    mutationFn: () => client.post('/tasks/carry-over', { from_date: day, to_date: next }),
    onSettled: refresh,
  })

  const tasks = data?.tasks ?? []
  const left = tasks.filter((t) => !t.done).length

  return (
    <>
      {isToday && <HabitsRow day={day} habits={data?.habits ?? []} />}

      <section className="t-section">
        <div className="t-row-head">
          <div className="t-seg" role="tablist">
            <button role="tab" aria-selected={isToday} className={isToday ? 'on' : ''} onClick={() => setDay(today)}>
              Сегодня
            </button>
            <button
              role="tab"
              aria-selected={!isToday}
              className={!isToday ? 'on' : ''}
              onClick={() => setDay(shiftDay(today, 1))}
            >
              Завтра{isToday && data && data.tomorrow_count > 0 ? ` · ${data.tomorrow_count}` : ''}
            </button>
          </div>
          <span className="t-label">{tasks.length ? `осталось ${left}` : ''}</span>
        </div>

        <div className="t-tasks-wrap">
          <div className="t-tasks">
            {tasks.length === 0 && <p className="t-empty">{isToday ? 'Дел на сегодня нет' : 'На завтра пусто'}</p>}
            {tasks.map((t) => (
              <TaskRow key={t.id} task={t} day={day} onMove={(x) => move.mutate(x)} />
            ))}
          </div>
          {tasks.length > 5 && <div className="t-fade" aria-hidden="true" />}
        </div>

        <div className="t-add-row">
          <form
            className="t-add"
            onSubmit={(e) => {
              e.preventDefault()
              if (text.trim()) add.mutate(text.trim())
            }}
          >
            <input
              className="t-add-input"
              value={text}
              placeholder={isToday ? '+ дело' : '+ дело на завтра'}
              aria-label="Новое дело"
              enterKeyHint="done"
              onChange={(e) => setText(e.target.value)}
            />
          </form>
          {isToday && left > 0 && (
            <button className="t-carry" onClick={() => carry.mutate()} disabled={carry.isPending}>
              невыполненное → завтра
            </button>
          )}
        </div>
      </section>
    </>
  )
}

function ThoughtBar({ today }: { today: string }) {
  const qc = useQueryClient()
  const { showToast } = useToastStore()
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const save = useMutation({
    mutationFn: (t: string) => client.post('/thoughts', { date: today, text: t }),
    onSuccess: () => {
      setText('')
      showToast('Мысль в логе дня')
      qc.invalidateQueries({ queryKey: ['day', today] })
      qc.invalidateQueries({ queryKey: ['thoughts', today] })
    },
    onError: () => showToast('Не сохранилось, попробуй ещё раз'),
  })

  const onText = useCallback((t: string) => setText((prev) => (prev ? prev + ' ' : '') + t), [])
  const onUnavailable = useCallback(() => {
    showToast('Голос здесь недоступен — нажми микрофон на клавиатуре')
    inputRef.current?.focus()
  }, [showToast])
  const dictation = useDictation(onText, onUnavailable)

  const value = dictation.interim ? `${text}${text ? ' ' : ''}${dictation.interim}` : text

  return (
    <div className="t-thought-bar">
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
          placeholder={dictation.listening ? 'Слушаю…' : 'Мысль — уйдёт в лог дня'}
          aria-label="Мысль"
          onChange={(e) => setText(e.target.value)}
        />
        {text.trim() && !dictation.listening ? (
          <button type="submit" className="t-mic" aria-label="Сохранить мысль" disabled={save.isPending}>
            ↑
          </button>
        ) : (
          <button
            type="button"
            className={`t-mic${dictation.listening ? ' rec' : ''}`}
            aria-label={dictation.listening ? 'Остановить запись' : 'Записать голосом'}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
          >
            {dictation.listening ? <span className="t-rec-dot" /> : <MicIcon />}
          </button>
        )}
      </form>
    </div>
  )
}

export default function TodayPage() {
  const navigate = useNavigate()
  const today = localDay()

  const { data: day } = useQuery<DayResponse>({
    queryKey: ['day', today],
    queryFn: () => client.get<DayResponse>(`/day?date=${today}`).then((r) => r.data),
  })
  const { data: entries } = useQuery<EntryListResponse>({
    queryKey: ['entries'],
    queryFn: () => client.get<EntryListResponse>('/entries?page=1&limit=500').then((r) => r.data),
  })

  const bases = day?.emotion_bases ?? []

  return (
    <div className="v2 t-page">
      <header className="t-head">
        <span className="t-weekday">{capitalize(weekdayRu(today))}</span>
        <h1 className="t-date">{dayMonthRu(today)}</h1>
      </header>

      <Planner today={today} />

      <nav className="t-links">
        <button className="t-tile" onClick={() => navigate('/log')}>
          <span>Лог дня</span>
          <span className="t-tile-meta">{entries ? `${entries.streak} дн.` : ''}</span>
        </button>
        <button className="t-tile" onClick={() => navigate('/emotions')}>
          <span>Эмоции</span>
          <span className="t-dots" aria-label={`Записей сегодня: ${bases.length}`}>
            {bases.length === 0 && <span className="t-tile-meta">+</span>}
            {bases.slice(0, 5).map((b, i) => (
              <span key={i} className="t-dot" style={{ background: familyOf(b)?.color ?? '#6e6e74' }} />
            ))}
          </span>
        </button>
      </nav>

      <ThoughtBar today={today} />
    </div>
  )
}
