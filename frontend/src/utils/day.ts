import { addDays, format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'

/** Local calendar date as YYYY-MM-DD (not UTC: the day ends at local midnight). */
export const localDay = (d: Date = new Date()): string => format(d, 'yyyy-MM-dd')

export const shiftDay = (day: string, n: number): string => localDay(addDays(parseISO(day), n))

export const weekdayRu = (day: string): string => format(parseISO(day), 'EEEE', { locale: ru })

export const dayMonthRu = (day: string): string => format(parseISO(day), 'd MMMM', { locale: ru })

export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

export const weekdayEn = (day: string): string => format(parseISO(day), 'EEEE')

export const dayMonthEn = (day: string): string => format(parseISO(day), 'MMMM d')

/** "Today" / "Tomorrow" / "Yesterday", or null for other days. */
export const relativeDay = (day: string, today: string = localDay()): string | null => {
  if (day === today) return 'Today'
  if (day === shiftDay(today, 1)) return 'Tomorrow'
  if (day === shiftDay(today, -1)) return 'Yesterday'
  return null
}
