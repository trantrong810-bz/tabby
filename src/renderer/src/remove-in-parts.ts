import { MAX_BULK_IDS } from '../../shared/validation'

/** Bỏ nhiều dòng; danh sách tải không giới hạn mà một lệnh chỉ nhận MAX_BULK_IDS id. */
export async function removeInParts(
  rows: readonly { id: number }[],
  remove: (ids: number[]) => Promise<unknown>,
): Promise<void> {
  const ids = rows.map((row) => row.id)
  for (let i = 0; i < ids.length; i += MAX_BULK_IDS) await remove(ids.slice(i, i + MAX_BULK_IDS))
}
