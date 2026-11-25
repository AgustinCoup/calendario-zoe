export type DateKey = string // YYYY-MM-DD (local)

export interface Folder {
  id: string
  name: string
  /** `#rrggbb`. */
  color: string
  createdAt: number
}

export interface Item {
  id: string
  title: string
  note?: string
  date: DateKey | null
  /** The folder it belongs to; always the id of an existing folder (unknown ids fall back to General). */
  folderId: string
  /** Manual position among the untimed tasks of its day (or of the undated group); timed tasks have none. */
  order?: number
  /** Start time, strict `HH:MM`. No start means "all day". */
  start?: string
  durationMin?: number
  /** A v1 `time` that could not be read as a time, kept verbatim so no data is lost. */
  legacyTime?: string
  done: boolean
  createdAt: number
}

/** Everything the app persists in the items document. */
export interface ItemsState {
  items: Item[]
  folders: Folder[]
}
