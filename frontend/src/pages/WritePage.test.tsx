import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import WritePage from './WritePage'

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({}),
  useSearchParams: () => [new URLSearchParams()],
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const { post, showToast } = vi.hoisted(() => ({
  post: vi.fn(() => Promise.resolve({ data: { id: 'new-entry' } })),
  showToast: vi.fn(),
}))

vi.mock('../api/client', () => ({
  default: { post, put: vi.fn(), delete: vi.fn() },
  imgUrl: (p: string) => p,
}))

vi.mock('../store/toastStore', () => ({
  useToastStore: () => ({ showToast }),
}))

describe('WritePage', () => {
  beforeEach(() => localStorage.clear())

  it('shows a single day field, no tasks or thoughts blocks', () => {
    render(<WritePage />)
    expect(screen.getByPlaceholderText('How did the day go?')).toBeTruthy()
    expect(screen.queryByText('TASKS')).toBeNull()
    expect(screen.queryByText('THOUGHTS')).toBeNull()
  })

  it('saves only the day text', async () => {
    render(<WritePage />)
    fireEvent.change(screen.getByPlaceholderText('How did the day go?'), {
      target: { value: 'Just the day' },
    })
    fireEvent.click(screen.getByText('Save'))
    await waitFor(() => expect(post).toHaveBeenCalled())
    const body = (post.mock.calls[0] as unknown[])[1] as Record<string, unknown>
    expect(body.day_text).toBe('Just the day')
    expect('thought_text' in body).toBe(false)
    await waitFor(() => expect(Object.keys(localStorage).some((k) => k.startsWith('memoir:draft:'))).toBe(false))
  })

  it('keeps typed text in localStorage and restores it', () => {
    const { unmount } = render(<WritePage />)
    fireEvent.change(screen.getByPlaceholderText('How did the day go?'), {
      target: { value: 'half-written' },
    })
    unmount()
    render(<WritePage />)
    expect((screen.getByPlaceholderText('How did the day go?') as HTMLTextAreaElement).value).toBe('half-written')
    expect(screen.getByText('Restored unsaved text.')).toBeTruthy()
  })

  it('still requires some text', () => {
    post.mockClear()
    render(<WritePage />)
    fireEvent.click(screen.getByText('Save'))
    expect(post).not.toHaveBeenCalled()
    expect(showToast).toHaveBeenCalledWith('Write something first')
  })
})
