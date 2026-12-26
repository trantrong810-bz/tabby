// Chiếu trang đang xem vào khung app khi bảng chọn hay hộp thoại che trang
// (docs/plans/trang-phia-sau.md). CHỈ CLAUDE sửa: quyết định ai được xem hình của trang tài khoản.

/** Phần của WebFrameMain dùng để nhận ra khung trang. */
export interface FrameId {
  readonly frameTreeNodeId: number
}

export interface PageMirrorDeps<Frame extends FrameId> {
  /** Khung chính của trang giao diện app; null khi cửa sổ đã đóng. */
  shellFrame(): Frame | null
  /** Khung chính của trang đang xem; null khi không có trang nào. */
  pageFrame(): Frame | null
}

/**
 * Trả lời `getDisplayMedia` của session giao diện app: chỉ khung chính của app được xem, chỉ thấy trang
 * đang xem, chỉ có hình. Mọi yêu cầu khác nhận null (từ chối).
 */
export function createPageMirror<Frame extends FrameId>(
  deps: PageMirrorDeps<Frame>,
): (request: { frame: FrameId | null; videoRequested: boolean }) => { video: Frame } | null {
  return ({ frame, videoRequested }) => {
    if (!videoRequested || !frame) return null
    if (frame.frameTreeNodeId !== deps.shellFrame()?.frameTreeNodeId) return null
    const video = deps.pageFrame()
    return video ? { video } : null
  }
}
