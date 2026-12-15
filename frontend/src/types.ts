export interface ImageResponse {
  id: string
  filename: string
  url: string
  position: number
  created_at: string
}

export interface EntryResponse {
  id: string
  user_id: string
  date: string
  day_text: string | null
  thought_text: string | null
  tomorrow_text: string | null
  created_at: string
  updated_at: string
  images: ImageResponse[]
}

export interface EntryListResponse {
  items: EntryResponse[]
  total: number
  streak: number
}

export interface Task {
  id: string
  date: string
  text: string
  done: boolean
  moved_count: number
  position: number
}

export interface Habit {
  id: string
  name: string
  position: number
  done: boolean
}

export interface Thought {
  id: string
  date: string
  text: string
  done: boolean
  created_at: string
}

export interface DayResponse {
  date: string
  tasks: Task[]
  habits: Habit[]
  thoughts: Thought[]
  tomorrow_count: number
  emotion_bases: string[]
  open_thoughts: number
}

export type BaseEmotion = 'joy' | 'surprise' | 'anger' | 'disgust' | 'sadness' | 'fear' | 'bad'

export interface EmotionEntry {
  id: string
  date: string
  happened: string | null
  thought: string | null
  feelings: string[]
  base: BaseEmotion | null
  important: string | null
  intrusive: boolean
  source: 'app' | 'notebook'
  created_at: string
}

export interface EmotionPage {
  id: string
  date: string
  url: string
  processed: boolean
  created_at: string
}
