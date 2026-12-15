import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import client, { imgUrl } from '../api/client'
import { useToastStore } from '../store/toastStore'
import { useAutoResizeTextarea } from '../hooks/useAutoResizeTextarea'
import { localDay } from '../utils/day'
import { clearDraft, loadDraft, saveDraft } from '../utils/draft'
import type { EntryResponse, ImageResponse } from '../types'

function formatDate(dateStr: string) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

interface PendingFile {
  file: File
  blobUrl: string
}

export default function WritePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const paramDate = searchParams.get('date')
  const initialDate =
    paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)
      ? paramDate
      : localDay()
  const queryClient = useQueryClient()
  const { showToast } = useToastStore()

  const draftKey = id ? `entry:${id}` : `entry:new:${initialDate}`
  const [dayText, setDayTextState] = useState(() => loadDraft<string>(draftKey) ?? '')
  const [restored, setRestored] = useState(() => loadDraft<string>(draftKey) !== null)
  const setDayText = (v: string) => {
    setDayTextState(v)
    saveDraft(draftKey, v)
  }
  const [savedImages, setSavedImages] = useState<ImageResponse[]>([])
  const [pending, setPending] = useState<PendingFile[]>([])
  const [saving, setSaving] = useState(false)

  const dayRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const blobUrlsRef = useRef<string[]>([])
  const autoResize = useAutoResizeTextarea()

  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  const { data: entry, isLoading } = useQuery<EntryResponse>({
    queryKey: ['entry', id],
    queryFn: () => client.get<EntryResponse>(`/entries/${id}`).then((r) => r.data),
    enabled: !!id,
    staleTime: 1000 * 60,
  })

  useEffect(() => {
    if (!entry) return
    // An unsaved draft wins over the server copy: it is newer by definition.
    const draft = loadDraft<string>(draftKey)
    setDayTextState(draft ?? entry.day_text ?? '')
    setRestored(draft !== null && draft !== (entry.day_text ?? ''))
    setSavedImages(entry.images)
    requestAnimationFrame(() => {
      if (dayRef.current) autoResize(dayRef.current)
    })
  }, [entry]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (dayRef.current) autoResize(dayRef.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const dateStr = entry?.date ?? initialDate
  const displayDate = formatDate(dateStr)

  const totalSlots = savedImages.length + pending.length

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    const newPending = files.map((file) => {
      const blobUrl = URL.createObjectURL(file)
      blobUrlsRef.current.push(blobUrl)
      return { file, blobUrl }
    })
    setPending((prev) => [...prev, ...newPending])
  }

  const removeSaved = async (imgId: string, entryId: string) => {
    try {
      await client.delete(`/entries/${entryId}/images/${imgId}`)
      setSavedImages((prev) => prev.filter((i) => i.id !== imgId))
      queryClient.invalidateQueries({ queryKey: ['entry', entryId] })
    } catch {
      showToast('Failed to remove image')
    }
  }

  const removePending = (idx: number) => {
    setPending((prev) => {
      URL.revokeObjectURL(prev[idx].blobUrl)
      blobUrlsRef.current = blobUrlsRef.current.filter((u) => u !== prev[idx].blobUrl)
      return prev.filter((_, i) => i !== idx)
    })
  }

  const handleSave = async () => {
    if (!dayText.trim()) {
      showToast('Write something first')
      return
    }
    setSaving(true)
    try {
      let entryId = id
      if (!id) {
        try {
          const res = await client.post<EntryResponse>('/entries', {
            date: initialDate,
            day_text: dayText,
          })
          entryId = res.data.id
        } catch (err: unknown) {
          const e = err as { response?: { status?: number; data?: { existing_id?: string } } }
          if (e.response?.status === 409) {
            const existingId = e.response.data?.existing_id
            showToast('Entry for today already exists')
            if (existingId) navigate(`/write/${existingId}`)
            return
          }
          throw err
        }
      } else {
        await client.put(`/entries/${id}`, { day_text: dayText })
      }

      for (const p of pending) {
        const form = new FormData()
        form.append('file', p.file)
        await client.post(`/entries/${entryId}/images`, form)
      }

      clearDraft(draftKey)
      queryClient.invalidateQueries({ queryKey: ['entries'] })
      if (entryId) queryClient.invalidateQueries({ queryKey: ['entry', entryId] })
      showToast('Entry saved')
      navigate('/log')
    } catch {
      showToast('Failed to save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  if (id && isLoading) {
    return <div className="loading-center">Loading…</div>
  }

  return (
    <div className="page">
      <div className="write-header">
        <button className="icon-btn" onClick={() => navigate('/log')} aria-label="Back">
          ←
        </button>
        <span className="write-date">{displayDate}</span>
        <button className="btn-save" onClick={handleSave} disabled={saving}>
          {saving ? '…' : 'Save'}
        </button>
      </div>

      <div className="write-blocks">
        <div className="write-block">
          {restored && <p className="block-hint">Restored unsaved text.</p>}
          <textarea
            ref={dayRef}
            className="block-textarea day-only"
            autoFocus={!id}
            placeholder="How did the day go?"
            aria-label="Day log"
            value={dayText}
            onChange={(e) => {
              setDayText(e.target.value)
              autoResize(e.target)
            }}
          />
        </div>
      </div>

      <div className="image-zone">
        <button
          className="img-upload-btn"
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          + Add photos{totalSlots > 0 ? ` (${totalSlots})` : ''}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
        {(savedImages.length > 0 || pending.length > 0) && (
          <div className="img-preview-grid">
            {savedImages.map((img) => (
              <div key={img.id} className="write-img-slot">
                <img className="write-img-thumb" src={imgUrl(img.url)} alt="" />
                <button
                  className="write-img-remove"
                  onClick={() => id && removeSaved(img.id, id)}
                  aria-label="Remove"
                >
                  ×
                </button>
              </div>
            ))}
            {pending.map((p, i) => (
              <div key={i} className="write-img-slot">
                <img className="write-img-thumb" src={p.blobUrl} alt="" />
                <button
                  className="write-img-remove"
                  onClick={() => removePending(i)}
                  aria-label="Remove"
                >
                  ×
                </button>
                <span className="write-img-pending-badge">pending</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
