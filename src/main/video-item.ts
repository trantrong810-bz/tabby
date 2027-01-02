// Lượt tải của yt-dlp trong hộp Tải về.
import type { DownloadItemLike } from './downloads'

/** Lượt tải của yt-dlp dưới dạng DownloadItem, để hộp Tải về dùng chung. Không tạm dừng được. */
export class VideoItem implements DownloadItemLike {
  path = ''
  received = 0
  total: number
  private updated: (() => void) | null = null
  private done:
    ((event: unknown, state: 'completed' | 'cancelled' | 'interrupted') => void) | null = null
  readonly canPause = false

  constructor(
    private readonly name: string,
    private readonly url: string,
    bytes: number,
    private readonly onCancel: () => void,
  ) {
    this.total = bytes
  }
  getFilename = (): string => this.name
  getURL = (): string => this.url
  getTotalBytes = (): number => this.total
  getReceivedBytes = (): number => this.received
  isPaused = (): boolean => false
  canResume = (): boolean => false
  pause = (): void => undefined
  resume = (): void => undefined
  cancel = (): void => this.onCancel()
  setSavePath = (path: string): void => {
    this.path = path
  }
  on = (_event: 'updated', listener: (event: unknown, state: 'progressing') => void): void => {
    this.updated = () => listener({}, 'progressing')
  }
  once = (
    _event: 'done',
    listener: (event: unknown, state: 'completed' | 'cancelled' | 'interrupted') => void,
  ): void => {
    this.done = listener
  }
  progress(received: number, total: number): void {
    this.received = received
    this.total = total
    this.updated?.()
  }
  finish(state: 'completed' | 'cancelled' | 'interrupted'): void {
    this.done?.({}, state)
  }
}
