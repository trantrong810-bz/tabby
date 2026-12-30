import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

/**
 * Trang web vẽ đè lên HTML, nên thứ gì hiện trên vùng trang thì phải ẩn trang. `popup` chỉ ẩn trang
 * (gợi ý của ô địa chỉ); `dialog` còn chặn phím tắt của trang.
 */
export type PageCover = 'popup' | 'dialog'

export interface PageCovers {
  /** Có gì đang che trang: ẩn trang web. */
  hidden: boolean
  /** Có hộp thoại, bảng hay danh sách đang mở: phím tắt của trang không chạy. */
  dialogOpen: boolean
}

type CoverFn = (kind: PageCover) => () => void

/** Ngoài khung app (lớp khóa, test) thì không có trang nào để ẩn. */
const CoverContext = createContext<CoverFn>(() => () => undefined)
const CoversContext = createContext<PageCovers>({ hidden: false, dialogOpen: false })

/** Đếm những gì đang che trang ở bên trong; đọc bằng `usePageCovers`. */
export function PageCoversProvider({ children }: { children: ReactNode }) {
  const [popups, setPopups] = useState(0)
  const [dialogs, setDialogs] = useState(0)
  const cover = useCallback<CoverFn>((kind) => {
    const set = kind === 'popup' ? setPopups : setDialogs
    set((n) => n + 1)
    return () => set((n) => n - 1)
  }, [])
  const dialogOpen = dialogs > 0
  const hidden = dialogOpen || popups > 0
  const covers = useMemo(() => ({ hidden, dialogOpen }), [hidden, dialogOpen])
  return (
    <CoverContext.Provider value={cover}>
      <CoversContext.Provider value={covers}>{children}</CoversContext.Provider>
    </CoverContext.Provider>
  )
}

export function usePageCovers(): PageCovers {
  return useContext(CoversContext)
}

/** Hộp thoại, bảng, menu tự khai báo đang che trang khi `open`; đóng hoặc gỡ khỏi màn thì tự thôi. */
export function useCoversPage(open: boolean, kind: PageCover = 'dialog'): void {
  const cover = useContext(CoverContext)
  // Layout effect: trang ẩn ngay trong lượt vẽ mà hộp hiện ra.
  useLayoutEffect(() => (open ? cover(kind) : undefined), [open, kind, cover])
}

/** Khai báo thay cho thành phần không tự gọi `useCoversPage`: đặt cạnh nó, cùng điều kiện hiện. */
export function CoversPage(): null {
  useCoversPage(true)
  return null
}
