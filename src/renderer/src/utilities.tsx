// Các tiện ích trong bảng Tiện ích. Thêm tiện ích: một dòng ở UTILITIES, tên ở i18n `utilities.name`, và
// màn của nó ở App.tsx.
import type { ReactNode } from 'react'
import { VideoIcon } from './components/icons'

export type UtilityId = 'video'

export interface Utility {
  id: UtilityId
  Icon: () => ReactNode
}

/** Theo thứ tự hiện trong bảng. */
export const UTILITIES: readonly Utility[] = [{ id: 'video', Icon: VideoIcon }]
