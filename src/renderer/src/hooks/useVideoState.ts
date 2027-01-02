import { applyChange } from '../../../shared/list-change'
import type { VideoState, VideoUpdate } from '../../../shared/videos'
import { useLiveList } from './useLiveList'

const load = (): Promise<VideoState> => window.api.getVideoState()
const subscribe = (listener: (update: VideoUpdate) => void): (() => void) =>
  window.api.onVideoState(listener)
const apply = (state: VideoState | null, { kit, jobs }: VideoUpdate): VideoState => ({
  kit,
  jobs: applyChange(state?.jobs ?? [], jobs),
})

/** Bộ công cụ và danh sách tải video; null khi chưa nạp xong. */
export const useVideoState = (): VideoState | null => useLiveList(load, subscribe, apply)
