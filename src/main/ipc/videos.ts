// Kênh IPC: tiện ích Tải video. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import { validateId, validateIdList, ValidationError } from '../../shared/validation'
import { validatePlaylistId, validateVideoRequest, validateVideoUrl } from '../../shared/videos'
import type { Handle, IpcDeps } from './types'

export function registerVideos(handle: Handle, { videos }: IpcDeps): void {
  handle(IPC.videosState, () => videos.state())
  handle(IPC.videosInstallKit, () => videos.installKit())
  handle(IPC.videosCancelKit, () => videos.cancelKit())
  handle(IPC.videosInfo, (url, cookies) => videos.info(validateVideoUrl(url), cookies === true))
  handle(IPC.videosPasteLink, () => videos.pasteLink())
  handle(IPC.videosStart, (request) => videos.start(validateVideoRequest(request)))
  handle(IPC.videosThumbnail, (id) => videos.thumbnail(validateId(id)))
  handle(IPC.videosPlaylistThumbnail, (url, cookies, id) =>
    videos.playlistThumbnail(validateVideoUrl(url), cookies === true, validatePlaylistId(id)),
  )
  handle(IPC.videosCancel, (id) => videos.cancel(validateId(id)))
  handle(IPC.videosRetry, (id) => videos.retry(validateId(id)))
  handle(IPC.videosRemove, (ids) => videos.remove(validateIdList(ids)))
  handle(IPC.videosClear, () => videos.clear())
  handle(IPC.videosOpen, (id) => videos.open(validateId(id)))
  handle(IPC.videosShowInFolder, (id) => videos.showInFolder(validateId(id)))
  handle(IPC.videosSites, () => videos.sites())
  handle(IPC.videosCookies, (url) => videos.cookies.state(validateVideoUrl(url)))
  handle(IPC.videosCookiesSave, (url, text) => {
    if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
    return videos.cookies.saveText(validateVideoUrl(url), text)
  })
  handle(IPC.videosCookiesFile, (url) => videos.cookies.saveFile(validateVideoUrl(url)))
  handle(IPC.videosCookiesAccount, (url, id) =>
    videos.cookies.saveAccount(validateVideoUrl(url), validateId(id)),
  )
  handle(IPC.videosCookiesAi, (url, allowed) =>
    videos.cookies.setAi(validateVideoUrl(url), allowed === true),
  )
  handle(IPC.videosCookiesRemove, (url) => videos.cookies.remove(validateVideoUrl(url)))
}
