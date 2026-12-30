import type { Account, AccountType, ProxyServer } from '../../shared/types'

/** Dữ liệu dùng chung cho mọi phần của khung app. */
export interface AppData {
  types: AccountType[]
  accounts: Account[]
  proxies: ProxyServer[]
  /** Tải lại loại và tài khoản sau khi sửa. */
  reload: () => Promise<void>
}
