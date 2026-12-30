import type {
  Account,
  AccountLifecyclePatch,
  AccountPatch,
  AccountType,
  AccountTypePatch,
  BulkAccountPatch,
  NewAccount,
  NewAccountType,
  Trash,
} from './types'

/**
 * Thao tác dữ liệu, chạy đồng bộ trong main (src/main/db.ts hiện thực).
 * Mọi hàm chỉ thấy bản ghi chưa xóa mềm (deleted_at IS NULL).
 */
export interface Repository {
  listAccountTypes(): AccountType[]
  /** Một loại; null nếu không có hoặc đã xóa. */
  getAccountType(id: number): AccountType | null
  createAccountType(input: NewAccountType): AccountType
  /** Ném NotFoundError nếu không có hoặc đã xóa. */
  updateAccountType(id: number, patch: AccountTypePatch): AccountType
  /** Xóa mềm loại và mọi tài khoản của nó. Ném NotFoundError nếu không có. */
  removeAccountType(id: number): void
  /** Không truyền typeId thì trả mọi tài khoản. Sắp theo sort_order rồi id. */
  listAccounts(typeId?: number): Account[]
  /** Một tài khoản; null nếu không có hoặc đã xóa. Nhanh hơn nhiều so với tìm trong `listAccounts()`. */
  getAccount(id: number): Account | null
  getAccountByUid(uid: string): Account | null
  /**
   * Tìm không phân biệt hoa thường, có dấu hay không dấu: đúng ID, hoặc trong tên, tên đăng nhập,
   * ghi chú, nhãn (`accountMatches` ở shared/text.ts). Chuỗi rỗng trả [].
   */
  searchAccounts(query: string): Account[]
  /** Ném NotFoundError nếu typeId không có hoặc đã xóa. */
  createAccount(input: NewAccount): Account
  updateAccount(id: number, patch: AccountPatch): Account
  /** Thông tin tài khoản vừa đổi ở chỗ khác (cookie): đổi "Sửa lần cuối". */
  touchAccounts(ids: number[]): void
  /**
   * Tên con vật sẽ được điền nếu để trống tên gợi nhớ (chưa giữ chỗ). Tên hệ thống đã điền thì không
   * bao giờ dùng lại, kể cả khi tài khoản đã đổi tên hoặc xóa vĩnh viễn. '' nếu không có danh sách tên.
   */
  suggestNickname(): string
  /** Điền tên cho mọi tài khoản đang trống tên gợi nhớ (cả trong Thùng rác); trả số đã điền. */
  fillNicknames(): number
  removeAccount(id: number): void
  /**
   * Sửa nhiều tài khoản trong một transaction; bỏ qua id không có hoặc đã xóa. Ném NotFoundError
   * (không đổi gì) nếu `typeId` không có. Trả các tài khoản đã sửa.
   */
  updateAccounts(ids: number[], patch: BulkAccountPatch): Account[]
  /** Chuyển nhiều tài khoản vào Thùng rác; bỏ qua id không có hoặc đã xóa. Trả số đã chuyển. */
  removeAccounts(ids: number[]): number
  /** Loại và tài khoản đã xóa, mới xóa trước. */
  listTrash(): Trash
  /** Khôi phục tài khoản (kèm loại của nó nếu loại cũng đã xóa). Trả số đã khôi phục. */
  restoreAccounts(ids: number[]): number
  /** Khôi phục loại và các tài khoản bị xóa cùng lúc với loại. Ném NotFoundError nếu không có trong Thùng rác. */
  restoreAccountType(id: number): void
  /** Xóa vĩnh viễn tài khoản đang trong Thùng rác (bỏ qua tài khoản chưa xóa). Trả uid đã xóa. */
  purgeAccounts(ids: number[]): string[]
  /** Xóa vĩnh viễn loại đang trong Thùng rác và mọi tài khoản của nó. Trả uid đã xóa. */
  purgeAccountType(id: number): string[]
  /** Xóa vĩnh viễn mọi thứ trong Thùng rác. Trả uid đã xóa. */
  emptyTrash(): string[]
  /** Sắp xếp lại tài khoản của một loại; `ids` phải đúng là mọi tài khoản đang có của loại. */
  reorderAccounts(typeId: number, ids: number[]): void
  /** Sắp xếp lại các loại; `ids` phải đúng là mọi loại đang có. */
  reorderAccountTypes(ids: number[]): void
  /** Bật/tắt MCP cho cả loại (mặc định bật). Ném NotFoundError nếu không có. */
  setAccountTypeMcp(id: number, enabled: boolean): AccountType
  /** Bật/tắt cho AI thao tác trên trang của cả loại (mặc định bật). Ném NotFoundError nếu không có. */
  setAccountTypePageControl(id: number, enabled: boolean): AccountType
  setAccountTypeAiNotes(id: number, notes: string): AccountType
  /** Icon riêng của loại (`lucide:<tên>` hoặc PNG data URL), null = icon tự động. Ném NotFoundError. */
  setAccountTypeIcon(id: number, icon: string | null): AccountType
  /** Màu nền ô icon (`#rrggbb`) hoặc null = không nền. Ném NotFoundError. */
  setAccountTypeIconBg(id: number, color: string | null): AccountType
  /** Favicon tự lấy của loại (PNG data URL) hoặc null. */
  setAccountTypeAutoIcon(id: number, icon: string | null): void
  /** Bật/tắt MCP riêng một tài khoản (mặc định bật; chỉ có tác dụng khi loại đã bật). */
  setAccountMcp(id: number, enabled: boolean): Account
  /** Ghim "luôn chạy" và thời gian ngủ/đóng riêng. Ném NotFoundError nếu không có. */
  setAccountLifecycle(id: number, patch: AccountLifecyclePatch): Account
}
