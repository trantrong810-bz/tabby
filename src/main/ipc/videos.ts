// Kênh IPC: tiện ích Tải video. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import { validateId } from '../../shared/validation'
import { validateVideoRequest, validateVideoUrl } from '../../shared/videos'
import type { Handle, IpcDeps } from './types'

export function registerVideos(handle: Handle, { videos }: IpcDeps): void {
  handle(IPC.videosState, () => videos.state())
  handle(IPC.videosInstallKit, () => videos.installKit())
  handle(IPC.videosCancelKit, () => videos.cancelKit())
  handle(IPC.videosInfo, (url) => videos.info(validateVideoUrl(url)))
  handle(IPC.videosPasteLink, () => videos.pasteLink())
  handle(IPC.videosStart, (request) => videos.start(validateVideoRequest(request)))
  handle(IPC.videosThumbnail, (id) => videos.thumbnail(validateId(id)))
  handle(IPC.videosCancel, (id) => videos.cancel(validateId(id)))
  handle(IPC.videosRetry, (id) => videos.retry(validateId(id)))
  handle(IPC.videosRemove, (id) => videos.remove(validateId(id)))
  handle(IPC.videosClear, () => videos.clear())
  handle(IPC.videosOpen, (id) => videos.open(validateId(id)))
  handle(IPC.videosShowInFolder, (id) => videos.showInFolder(validateId(id)))
}
