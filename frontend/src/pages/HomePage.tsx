import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import client, { imgUrl } from '../api/client'
import { useAuthStore } from '../store/authStore'
import EntryCalendar from '../components/EntryCalendar'
import { buildEntryDateMap } from '../utils/entryDateMap'
import { localDay } from '../utils/day'
import type { EntryListResponse, EntryResponse, Thought } from '../types'

function formatDate(dateStr: string) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function DayThoughts({ thoughts }: { thoughts: Thought[] }) {
  if (thoughts.length === 0) return null
  return (
    <ul className="ec-thoughts">
      {thoughts.slice(0, 3).map((t) => (
        <li key={t.id}>{t.text}</li>
      ))}
      {thoughts.length > 3 && <li className="ec-more">+{thoughts.length - 3} more</li>}
    </ul>
  )
}

function ThoughtDayCard({ date, thoughts }: { date: string; thoughts: Thought[] }) {
  const navigate = useNavigate()
  const go = () => navigate(`/write?date=${date}`)
  return (
    <div className="entry-card thoughts-only" onClick={go} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go()}>
      <div className="entry-card__main">
        <div className="ec-date">{formatDate(date)}</div>
        <DayThoughts thoughts={thoughts} />
        <div className="ec-cta">Write the day →</div>
      </div>
    </div>
  )
}

function EntryCard({ entry, thoughts }: { entry: EntryResponse; thoughts: Thought[] }) {
  const navigate = useNavigate()
  const imgs = entry.images
  return (
    <div
      className="entry-card"
      onClick={() => navigate(`/entry/${entry.id}`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && navigate(`/entry/${entry.id}`)}
    >
      <div className="entry-card__main">
        <div className="ec-date">{formatDate(entry.date)}</div>
        {entry.day_text && <div className="ec-day">{entry.day_text}</div>}
        {entry.thought_text && <div className="ec-thought">{entry.thought_text}</div>}
        <DayThoughts thoughts={thoughts} />
        {imgs.length > 0 && (
          <div className="ec-images">
            {imgs[0] && <img className="ec-th" src={imgUrl(imgs[0].url)} alt="" />}
            {imgs[1] && <img className="ec-sq" src={imgUrl(imgs[1].url)} alt="" />}
            {imgs.slice(2, 3).map((img) => (
              <img key={img.id} className="ec-th" src={imgUrl(img.url)} alt="" />
            ))}
            {imgs.length > 3 && (
              <div className="ec-badge">+{imgs.length - 3}</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const { user, clear } = useAuthStore()
  const [infoOpen, setInfoOpen] = useState(false)

  const { data, isLoading } = useQuery<EntryListResponse>({
    queryKey: ['entries'],
    queryFn: () =>
      client.get<EntryListResponse>('/entries?page=1&limit=500').then((r) => r.data),
    staleTime: 1000 * 60,
  })

  const { data: thoughts } = useQuery<Thought[]>({
    queryKey: ['thoughts', 'all'],
    queryFn: () => client.get<Thought[]>('/thoughts').then((r) => r.data),
    staleTime: 1000 * 30,
  })

  const today = localDay()
  const todayEntry = data?.items.find((e) => e.date === today)
  const streak = data?.streak ?? 0
  const entryMap = useMemo(() => buildEntryDateMap(data?.items ?? []), [data])

  // Thoughts live in their own inbox but also belong to the day they were written
  const thoughtsByDate = useMemo(() => {
    const m = new Map<string, Thought[]>()
    for (const t of [...(Array.isArray(thoughts) ? thoughts : [])].reverse()) m.set(t.date, [...(m.get(t.date) ?? []), t])
    return m
  }, [thoughts])

  type Row = { date: string; entry?: EntryResponse }
  const rows = useMemo<Row[]>(() => {
    const byDate = new Map<string, Row>()
    for (const e of data?.items ?? []) byDate.set(e.date, { date: e.date, entry: e })
    for (const d of thoughtsByDate.keys()) if (!byDate.has(d)) byDate.set(d, { date: d })
    return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date))
  }, [data, thoughtsByDate])

  const handleLogout = () => {
    clear()
    navigate('/login')
  }

  return (
    <div className="page">
      <div className="header">
        <button className="icon-btn" onClick={() => navigate('/')} aria-label="Back to today">
          ←
        </button>
        <span className="log-title">Day log</span>
        <button className="icon-btn" onClick={() => setInfoOpen(true)} aria-label="Info">
          •••
        </button>
      </div>

      <EntryCalendar entryMap={entryMap} streak={streak} thoughtDates={thoughtsByDate} />

      <div className="today-pill-row">
        {todayEntry ? (
          <span className="today-pill done">
            Today ✓
          </span>
        ) : (
          <button
            className="today-pill pending today-pill-btn"
            onClick={() => navigate('/write')}
          >
            <span className="pulse-dot" />
            + write today
          </button>
        )}
      </div>

      <div className="section-header">
        <span className="section-title">Entries</span>
        <span className="section-line" />
      </div>

      {isLoading && <div className="loading-center">Loading…</div>}

      {!isLoading && rows.length === 0 && (
        <div className="empty-state">
          <span>✦</span>
          First page not written yet
        </div>
      )}

      {!isLoading && rows.length > 0 && (
        <div className="ec-list">
          {rows.map((r) =>
            r.entry ? (
              <EntryCard key={r.date} entry={r.entry} thoughts={thoughtsByDate.get(r.date) ?? []} />
            ) : (
              <ThoughtDayCard key={r.date} date={r.date} thoughts={thoughtsByDate.get(r.date) ?? []} />
            )
          )}
        </div>
      )}

      <button className="fab" onClick={() => todayEntry ? navigate(`/write/${todayEntry.id}`) : navigate('/write')} aria-label="Write entry">
        +
      </button>

      {infoOpen && (
        <div className="modal-overlay" onClick={() => setInfoOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <p className="modal-email">{user?.email}</p>
            <button className="btn-grad" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
