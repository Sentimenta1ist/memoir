import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import client from '../api/client'
import { useToastStore } from '../store/toastStore'
import { localDay } from '../utils/day'
import { FAMILIES, familyOf } from '../utils/emotions'
import type { BaseEmotion, EmotionEntry } from '../types'

const R = 98
const r = 24

function polar(radius: number, deg: number): [number, number] {
  const t = ((deg - 90) * Math.PI) / 180
  return [radius * Math.cos(t), radius * Math.sin(t)]
}

function sectorPath(i: number): string {
  const a0 = i * 60
  const a1 = a0 + 60
  const [x0, y0] = polar(R, a0)
  const [x1, y1] = polar(R, a1)
  const [x2, y2] = polar(r, a1)
  const [x3, y3] = polar(r, a0)
  return `M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 0 0 ${x3} ${y3}Z`
}

function Wheel({ active, onPick }: { active: BaseEmotion | null; onPick: (b: BaseEmotion) => void }) {
  return (
    <svg className="w-wheel" viewBox="-100 -100 200 200" role="group" aria-label="Колесо эмоций">
      {FAMILIES.map((f, i) => {
        const [tx, ty] = polar(62, i * 60 + 30)
        const on = active === f.id
        return (
          <g
            key={f.id}
            role="button"
            tabIndex={0}
            aria-label={f.label}
            aria-pressed={on}
            className="w-sector"
            opacity={active && !on ? 0.35 : 1}
            onClick={() => onPick(f.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onPick(f.id)}
          >
            <path d={sectorPath(i)} fill={f.color} stroke="#0e0e10" strokeWidth={3} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize="10" fontWeight="600" fill="#0e0e10">
              {f.label}
            </text>
          </g>
        )
      })}
      <circle r={r - 2} fill="#0e0e10" />
    </svg>
  )
}

export default function EmotionFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { showToast } = useToastStore()

  const [happened, setHappened] = useState('')
  const [thought, setThought] = useState('')
  const [feelings, setFeelings] = useState<string[]>([])
  const [base, setBase] = useState<BaseEmotion | null>(null)
  const [important, setImportant] = useState('')
  const [intrusive, setIntrusive] = useState(false)
  const [custom, setCustom] = useState('')

  const { data: existing } = useQuery<EmotionEntry[]>({
    queryKey: ['emotions'],
    queryFn: () => client.get<EmotionEntry[]>('/emotions').then((res) => res.data),
    enabled: !!id,
  })
  const entry = existing?.find((e) => e.id === id)

  useEffect(() => {
    if (!entry) return
    setHappened(entry.happened ?? '')
    setThought(entry.thought ?? '')
    setFeelings(entry.feelings)
    setBase(entry.base)
    setImportant(entry.important ?? '')
    setIntrusive(entry.intrusive)
  }, [entry])

  const done = () => {
    qc.invalidateQueries({ queryKey: ['emotions'] })
    qc.invalidateQueries({ queryKey: ['day'] })
    navigate('/emotions')
  }

  const save = useMutation({
    mutationFn: () => {
      const body = { happened, thought, feelings, base, important, intrusive }
      return id ? client.patch(`/emotions/${id}`, body) : client.post('/emotions', { ...body, date: localDay() })
    },
    onSuccess: done,
    onError: () => showToast('Не сохранилось, попробуй ещё раз'),
  })
  const remove = useMutation({ mutationFn: () => client.delete(`/emotions/${id}`), onSuccess: done })

  const fam = familyOf(base)
  const toggleWord = (w: string) =>
    setFeelings((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]))
  const addCustom = () => {
    const w = custom.trim().toLowerCase()
    if (w && !feelings.includes(w)) setFeelings((p) => [...p, w])
    setCustom('')
  }
  const canSave = intrusive || happened.trim() || feelings.length > 0

  return (
    <div className="v2 f-page">
      <header className="e-top">
        <button className="v2-back" onClick={() => navigate('/emotions')}>← Отмена</button>
        {id && (
          <button className="v2-back" onClick={() => confirm('Удалить запись?') && remove.mutate()}>
            Удалить
          </button>
        )}
      </header>

      <label className="f-line">
        <span className="e-sign">●</span>
        <input value={happened} onChange={(e) => setHappened(e.target.value)} placeholder="что случилось" aria-label="Что случилось" />
      </label>
      <label className="f-line">
        <span className="e-sign">→</span>
        <input value={thought} onChange={(e) => setThought(e.target.value)} placeholder="что думал" aria-label="Что думал" />
      </label>

      <section className="f-feel">
        <div className="f-feel-head">
          <span className="e-sign">~</span>
          <span className={feelings.length ? '' : 'v2-muted'}>
            {feelings.length ? feelings.join(', ') : 'что чувствовал'}
          </span>
        </div>
        <p className="f-step v2-muted">
          {fam ? `${fam.label}: выбери слово точнее, можно несколько` : '1. Выбери цвет в колесе — какая это эмоция в целом'}
        </p>
        <div className="f-wheel-row">
          <Wheel active={base} onPick={setBase} />
          {fam && (
            <div className="f-words">
              {fam.words.map((w) => (
                <button
                  key={w}
                  className={`f-word${feelings.includes(w) ? ' on' : ''}`}
                  style={feelings.includes(w) ? { background: fam.color } : undefined}
                  onClick={() => toggleWord(w)}
                >
                  {w}
                </button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); addCustom() }}>
                <input
                  className="f-word-input"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onBlur={addCustom}
                  placeholder="своё слово"
                  aria-label="Своё слово"
                />
              </form>
            </div>
          )}
        </div>
      </section>

      <label className="f-line">
        <span className="e-sign">◆</span>
        <input value={important} onChange={(e) => setImportant(e.target.value)} placeholder="что для меня важно · по желанию" aria-label="Что для меня важно" />
      </label>

      <label className="f-check">
        <input type="checkbox" checked={intrusive} onChange={(e) => setIntrusive(e.target.checked)} />
        Н · навязчивая мысль, без разбора
      </label>

      <div className="v2-bottom">
        <button className="v2-btn" onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
          {save.isPending ? 'Сохраняю…' : 'Сохранить'}
        </button>
      </div>
    </div>
  )
}
