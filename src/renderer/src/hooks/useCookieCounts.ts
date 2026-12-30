import { useCallback, useEffect, useState } from 'react'
import type { Account, AccountType } from '../../../shared/types'

/** Số cookie của từng tài khoản, đếm theo loại; `loadCookies` đếm lại các loại này. */
export function useCookieCounts(types: AccountType[], accounts: Account[]) {
  const [cookieCounts, setCookieCounts] = useState<Record<number, number>>({})
  const typeKey = types.map((type) => type.id).join(',')
  const loadCookies = useCallback((ids: number[]): void => {
    void Promise.all(ids.map((id) => window.api.getCookieCounts(id).catch(() => ({}))))
      // Gộp vào số đã có: đếm lại một loại không làm mất số của loại khác.
      .then((parts) =>
        setCookieCounts((prev) => Object.assign({}, prev, ...parts) as Record<number, number>),
      )
      .catch(() => undefined)
  }, [])

  // Thêm tài khoản hoặc loại khi màn đang mở thì đếm lại, để nhóm lọc Cookie có số của tài khoản mới.
  const accountKey = accounts.map((a) => a.id).join(',')
  useEffect(() => {
    if (typeKey !== '') loadCookies(typeKey.split(',').map(Number))
  }, [typeKey, accountKey, loadCookies])

  // Cookie của tài khoản đang mở vừa đổi: main gửi số mới.
  useEffect(
    () =>
      window.api.onCookieCount((id, count) =>
        setCookieCounts((prev) => (prev[id] === count ? prev : { ...prev, [id]: count })),
      ),
    [],
  )

  return { cookieCounts, loadCookies }
}
