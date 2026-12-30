// Ô địa chỉ kiểu Chrome: gợi ý từ lịch sử và từ Google. CHỈ CLAUDE sửa: dùng phiên của tài khoản.
import { clipboard, session } from 'electron'
import type { BrowserLookup } from './browser-lookup'
import type { AddressController } from './ipc/types'
import type { PageHistory } from './page-history'
import { partitionFor } from './partitions'
import { fetchSearchSuggestions } from './search-suggest'

export function createAddressController(
  browsers: Pick<BrowserLookup, 'uidOf'>,
  history: Pick<PageHistory, 'suggest'>,
): AddressController {
  return {
    suggest: async (accountId, text) => {
      const ses = session.fromPartition(partitionFor(browsers.uidOf(accountId)))
      const search = await fetchSearchSuggestions((url, init) => ses.fetch(url, init), text)
      return { history: accountId < 0 ? [] : history.suggest(accountId, text), search }
    },
    clipboardText: async () => (await clipboard.readText()).slice(0, 2048),
  }
}
