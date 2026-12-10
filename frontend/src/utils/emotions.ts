import type { BaseEmotion } from '../types'

export interface EmotionFamily {
  id: BaseEmotion
  label: string
  color: string
  words: string[]
}

/** Six base emotions of the Feelings Wheel, each with second-ring words. */
export const FAMILIES: EmotionFamily[] = [
  { id: 'joy', label: 'Радость', color: '#e8c872', words: ['гордость', 'азарт', 'благодарность', 'облегчение', 'интерес', 'нежность'] },
  { id: 'surprise', label: 'Удивление', color: '#7cc4b4', words: ['растерянность', 'воодушевление', 'изумление', 'шок'] },
  { id: 'anger', label: 'Гнев', color: '#d9806f', words: ['раздражение', 'обесцененность', 'обида', 'зависть', 'ревность', 'злость'] },
  { id: 'disgust', label: 'Отвращение', color: '#9fb070', words: ['неприязнь', 'осуждение', 'отторжение', 'неловкость'] },
  { id: 'sadness', label: 'Грусть', color: '#7f9fd8', words: ['одиночество', 'разочарование', 'вина', 'стыд', 'пустота', 'апатия'] },
  { id: 'fear', label: 'Страх', color: '#ab90d8', words: ['тревога', 'отверженность', 'беспомощность', 'неуверенность', 'беспокойство'] },
]

export const familyOf = (id: string | null | undefined): EmotionFamily | undefined =>
  FAMILIES.find((f) => f.id === id)
