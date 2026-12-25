import type { MuseUsage } from '../../shared/types'

/** Số liệu Muse mẫu cho test. */
export const museUsage = (patch: Partial<MuseUsage> = {}): MuseUsage => ({
  accountId: 1,
  quota: { weekUsed: 36, weekResetsOn: '2026-12-31', extraUsed: 43, extraLeft: 570_200_000 },
  readAt: new Date(2026, 11, 25, 14, 20).toISOString(),
  error: null,
  videosToday: 12,
  videosDay: 17,
  countingSince: new Date(2026, 11, 24, 8, 0).toISOString(),
  videosUnread: false,
  tasksDone: 286,
  tasksFailed: 10,
  tasksSince: new Date(2026, 11, 24, 8, 0).toISOString(),
  tasksUnread: false,
  reading: false,
  ...patch,
})
