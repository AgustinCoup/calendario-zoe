export type Priority = 'high' | 'medium' | 'low'
export type DateKey = string // YYYY-MM-DD (local)

export interface Item {
  id: string
  title: string
  note?: string
  date: DateKey | null
  time?: string
  priority: Priority
  done: boolean
  createdAt: number
}
