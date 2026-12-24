export const pageSize = 15
import type { Counts, Source } from './batch'
import type { Filter } from './quality'
import type { Health } from './dns'
export type Summary = {
  counts: Counts[]
  columns: number
  domains: number
  truncated: boolean
  project?: string
  demo?: boolean
}
export type Preview = { email: string; key: [number, number]; mask: number; health?: Health }
export type Page = {
  rows: Preview[]
  total: number
  suppressed: number
  blocked: number
  page: number
  filter: Filter
  kept: number
  removed: number
  review: number
  checked: number
  candidates: string[]
  expired: boolean
}
export type Task = { stage: string; fraction: number; seconds: number }
export type Request =
  | { action: 'open'; blob: Blob; name: string }
  | { action: 'checkpoint'; id: string; filter: Filter; page: number }
  | { action: 'save'; demo: boolean; title: string; filter: Filter; page: number }
  | { action: 'load'; sources: Source[]; name: string; rules: string }
  | { action: 'preview'; page: number; filter: Filter }
  | { action: 'export'; filter: Filter; includeMatches: boolean; handle?: FileSystemFileHandle }
  | { action: 'report' }
  | { action: 'change'; filter: Filter; key?: [number, number]; page: number }
  | { action: 'dns'; domains: string[]; filter: Filter }
  | { action: 'pause' | 'resume' | 'stop' }
export type Response =
  | Summary
  | Page
  | Task
  | { error: string; fatal: boolean }
  | { csv: Blob | null; report?: boolean }
  | { checkpoint: 'saved' | 'disabled' | 'failed' }
  | { notice: string; saved?: boolean }
