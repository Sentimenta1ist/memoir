import type { BaseEmotion } from '../types'

export interface EmotionFamily {
  id: BaseEmotion
  label: string
  color: string
  words: string[]
}

/** Seven core emotions of the Feelings Wheel (Willcox), each with its second-ring words. */
export const FAMILIES: EmotionFamily[] = [
  {
    id: 'joy', label: 'Радость', color: '#e8c872',
    words: ['спокойствие', 'удовлетворение', 'интерес', 'гордость', 'уверенность', 'принятие', 'доверие', 'оптимизм', 'игривость', 'благодарность', 'облегчение', 'азарт', 'нежность'],
  },
  {
    id: 'surprise', label: 'Удивление', color: '#7cc4b4',
    words: ['ошеломление', 'растерянность', 'изумление', 'воодушевление', 'шок'],
  },
  {
    id: 'anger', label: 'Гнев', color: '#d9806f',
    words: ['раздражение', 'злость', 'обида', 'горечь', 'униженность', 'подвели', 'агрессия', 'отстранённость', 'критичность', 'обесцененность', 'зависть', 'ревность'],
  },
  {
    id: 'disgust', label: 'Отвращение', color: '#9fb070',
    words: ['неодобрение', 'осуждение', 'неприязнь', 'отторжение', 'гадко', 'неловкость'],
  },
  {
    id: 'sadness', label: 'Грусть', color: '#7f9fd8',
    words: ['одиночество', 'уязвимость', 'отчаяние', 'вина', 'стыд', 'подавленность', 'боль', 'разочарование', 'пустота', 'апатия'],
  },
  {
    id: 'fear', label: 'Страх', color: '#ab90d8',
    words: ['испуг', 'тревога', 'беспокойство', 'неуверенность', 'беспомощность', 'отверженность', 'угроза'],
  },
  {
    id: 'bad', label: 'Плохо', color: '#a8a29a',
    words: ['усталость', 'стресс', 'загруженность', 'скука', 'перегруз'],
  },
]

export const familyOf = (id: string | null | undefined): EmotionFamily | undefined =>
  FAMILIES.find((f) => f.id === id)
