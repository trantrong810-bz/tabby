import { useCallback, useState } from 'react'
import type { UtilityId } from '../utilities'
import type { Screens } from './useScreens'

export interface UtilitiesState {
  /** Bảng chọn tiện ích đang mở. */
  menuOpen: boolean
  /** Các tiện ích đang mở, theo thứ tự tab. Giữ khi sang màn khác. */
  tabs: readonly UtilityId[]
  active: UtilityId | null
  toggleMenu: () => void
  closeMenu: () => void
  /** Mở tiện ích; đang mở rồi thì tới tab của nó. */
  open: (id: UtilityId) => void
  /** Đóng tab; hết tab thì về trang web. */
  close: (id: UtilityId) => void
}

export function useUtilities({ screen, open, close }: Screens): UtilitiesState {
  const [menuOpen, setMenuOpen] = useState(false)
  const [tabs, setTabs] = useState<readonly UtilityId[]>([])
  const [active, setActive] = useState<UtilityId | null>(null)
  const openUtility = useCallback(
    (id: UtilityId): void => {
      setMenuOpen(false)
      setTabs((prev) => (prev.includes(id) ? prev : [...prev, id]))
      setActive(id)
      open({ kind: 'utilities' })
    },
    [open],
  )
  return {
    menuOpen,
    tabs,
    active,
    toggleMenu: useCallback(() => setMenuOpen((prev) => !prev), []),
    closeMenu: useCallback(() => setMenuOpen(false), []),
    open: openUtility,
    close: (id) => {
      const rest = tabs.filter((tab) => tab !== id)
      setTabs(rest)
      if (active === id) setActive(rest.at(-1) ?? null)
      if (rest.length === 0 && screen?.kind === 'utilities') close()
    },
  }
}
