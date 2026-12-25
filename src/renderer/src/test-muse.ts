import type { MuseUsage } from '../../shared/types'

/** Số liệu Muse mẫu cho test. */
export const museUsage = (patch: Partial<MuseUsage> = {}): MuseUsage => ({
  accountId: 1,
  quota: { weekUsed: 36, weekResetsOn: '2026-12-31', extraUsed: 43, extraLeft: 570_200_000 },
  readAt: new Date(2026, 11, 25, 14, 20).toISOString(),
  error: null,
  videosToday: 12,
  videoSecondsToday: 65,
  videosWithoutLength: 0,
  requestsToday: 5,
  requestsWithVideo: 4,
  chatsReadAt: new Date(2026, 11, 25, 14, 30).toISOString(),
  chatsError: null,
  reading: false,
  chatsReading: false,
  ...patch,
})
