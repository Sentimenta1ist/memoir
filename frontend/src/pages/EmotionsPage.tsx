import { useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import client, { imgUrl } from '../api/client'
import { useToastStore } from '../store/toastStore'
import { capitalize, dayMonthRu, localDay, weekdayRu } from '../utils/day'
import { familyOf } from '../utils/emotions'
import type { EmotionEntry, EmotionPage } from '../types'

function Entry({ e, onOpen }: { e: EmotionEntry; onOpen: () => void }) {
  const fam = familyOf(e.base)
  if (e.intrusive && !e.happened && !e.feelings.length) {
    return (
      <button className="e-entry" onClick={onOpen}>
        <div className="e-line muted"><span className="e-sign">Н</span><span>навязчивое, без разбора</span></div>
      </button>
    )
  }
  return (
    <button className="e-entry" onClick={onOpen}>
      {e.happened && <div className="e-line"><span className="e-sign">●</span><span>{e.happened}</span></div>}
      {e.thought && <div className="e-line soft"><span className="e-sign">→</span><span>{e.thought}</span></div>}
      {(e.feelings.length > 0 || fam) && (
        <div className="e-line">
          <span className="e-sign">~</span>
          <span className="e-grow">{e.feelings.join(', ')}</span>
          {fam && (
            <span className="e-base" style={{ color: fam.color }}>
              <span className="e-dot" style={{ background: fam.color }} />
              {fam.label.toLowerCase()}
            </span>
          )}
        </div>
      )}
      {e.important && <div className="e-line soft"><span className="e-sign">◆</span><span>{e.important}</span></div>}
      {e.intrusive && <div className="e-line muted"><span className="e-sign">Н</span><span>была навязчивая мысль</span></div>}
    </button>
  )
}

export default function EmotionsPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { showToast } = useToastStore()
  const fileRef = useRef<HTMLInputElement>(null)
  const [params] = useSearchParams()
  const paramDay = params.get('d')
  const day = paramDay && /^\d{4}-\d{2}-\d{2}$/.test(paramDay) ? paramDay : localDay()
  const isToday = day === localDay()

  const { data: entries, isLoading } = useQuery<EmotionEntry[]>({
    queryKey: ['emotions'],
    queryFn: () => client.get<EmotionEntry[]>('/emotions').then((r) => r.data),
  })
  const { data: pages } = useQuery<EmotionPage[]>({
    queryKey: ['emotion-pages', 'pending'],
    queryFn: () => client.get<EmotionPage[]>('/emotion-pages?processed=false').then((r) => r.data),
  })

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) {
        const form = new FormData()
        form.append('date', day)
        form.append('file', f)
        await client.post('/emotion-pages', form)
      }
    },
    onSuccess: (_, files) => showToast(files.length > 1 ? `${files.length} фото добавлены` : 'Фото добавлено'),
    onError: () => showToast('Не загрузилось, попробуй ещё раз'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['emotion-pages'] }),
  })

  const byDay = useMemo(() => {
    const groups = new Map<string, EmotionEntry[]>()
    for (const e of entries ?? []) {
      const list = groups.get(e.date) ?? []
      list.push(e)
      groups.set(e.date, list)
    }
    return [...groups.entries()]
  }, [entries])

  const weekDots = useMemo(() => {
    const out: string[] = []
    for (const e of entries ?? []) {
      if (out.length >= 14) break
      if (e.base) out.push(familyOf(e.base)!.color)
    }
    return out.reverse()
  }, [entries])

  return (
    <div className="v2 e-page">
      <header className="e-top">
        <button className="v2-back" onClick={() => navigate(isToday ? '/' : `/?d=${day}`)}>
          ← {isToday ? 'Сегодня' : `${capitalize(weekdayRu(day))}, ${dayMonthRu(day)}`}
        </button>
      </header>
      <div className="e-title-row">
        <h1 className="v2-h1">Дневник эмоций</h1>
        <span className="e-week" aria-hidden="true">
          {weekDots.map((c, i) => <span key={i} className="e-dot" style={{ background: c }} />)}
        </span>
      </div>

      {pages && pages.length > 0 && (
        <section className="e-pages">
          <div className="e-pages-thumbs">
            {pages.slice(0, 4).map((p) => (
              <a key={p.id} href={imgUrl(p.url)} target="_blank" rel="noreferrer">
                <img src={imgUrl(p.url)} alt="Страница тетради" />
              </a>
            ))}
          </div>
          <div className="e-pages-text">
            <span>Из тетради · {pages.length}</span>
            <span className="v2-muted">ждут разбора: Claude перенесёт в формат и посчитает статистику</span>
          </div>
        </section>
      )}

      {isLoading && <p className="v2-muted">Загрузка…</p>}
      {!isLoading && byDay.length === 0 && (
        <div className="e-empty">
          <p>Пока пусто.</p>
          <p className="v2-muted">● что случилось · → что думал · ~ что чувствовал · ◆ что важно</p>
        </div>
      )}

      {byDay.map(([day, list]) => (
        <section key={day} className="e-day">
          <h2 className="e-day-head">
            {capitalize(weekdayRu(day))}, {dayMonthRu(day)}
            {day === localDay() && <span className="v2-muted"> · сегодня</span>}
          </h2>
          {list.map((e) => <Entry key={e.id} e={e} onOpen={() => navigate(`/emotions/${e.id}`)} />)}
        </section>
      ))}

      <div className="v2-bottom">
        <button className="v2-btn ghost" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
          {upload.isPending ? 'Загружаю…' : 'Фото страницы'}
        </button>
        <button className="v2-btn" onClick={() => navigate(isToday ? '/emotions/new' : `/emotions/new?d=${day}`)}>
          + Запись{isToday ? '' : ` · ${dayMonthRu(day)}`}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) upload.mutate(files)
          }}
        />
      </div>
    </div>
  )
}
