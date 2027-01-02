import { DatabaseSync } from 'node:sqlite'

/** Bảng proxy (migration 12 và ensureTables). Mật khẩu mã hóa bằng kho (src/main/proxy-store.ts). */
export const PROXIES_TABLE = `
CREATE TABLE IF NOT EXISTS proxies (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  protocol     TEXT NOT NULL,
  host         TEXT NOT NULL,
  port         INTEGER NOT NULL,
  username     TEXT NOT NULL DEFAULT '',
  password_enc TEXT,
  notes        TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'unknown',
  exit_ip      TEXT,
  latency_ms   INTEGER,
  checked_at   TEXT,
  updated_at   TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS proxies_identity ON proxies(protocol, host, port, username);
`

/**
 * Theo dõi tài khoản Muse (migration 19). Không dùng tên muse_usage: bản thử của PR #54 đã tạo bảng đó.
 * Lỗi của lần đọc cuối nằm riêng để vẫn giữ số cũ.
 */
const MUSE_TABLES = `
CREATE TABLE IF NOT EXISTS muse_quota (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  week_used REAL,
  week_resets_on TEXT,
  extra_used REAL,
  extra_left REAL,
  read_at TEXT,
  error TEXT,
  counting_since TEXT
);
CREATE TABLE IF NOT EXISTS muse_videos (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  video_key TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  counted INTEGER NOT NULL,
  PRIMARY KEY (account_id, video_key)
);
CREATE TABLE IF NOT EXISTS muse_tasks (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  done INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0
);
`

export const MIGRATIONS: string[] = [
  `
CREATE TABLE account_types (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  home_url    TEXT NOT NULL,
  color       TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  deleted_at  TEXT,
  mcp_enabled INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL
);

CREATE TABLE accounts (
  id          INTEGER PRIMARY KEY,
  type_id     INTEGER NOT NULL REFERENCES account_types(id),
  uid         TEXT NOT NULL UNIQUE,
  label       TEXT NOT NULL,
  username    TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  deleted_at  TEXT,
  mcp_enabled INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL
);

CREATE INDEX idx_accounts_type_id ON accounts(type_id);
CREATE INDEX idx_accounts_deleted_at ON accounts(deleted_at);

CREATE TABLE mcp_audit (
  id          INTEGER PRIMARY KEY,
  at          TEXT NOT NULL,
  client      TEXT,
  tool        TEXT NOT NULL,
  args_json   TEXT NOT NULL,
  result      TEXT NOT NULL
);
`,
  // 2 (đợt 6–7, MCP): bảng cài đặt; công tắc MCP của tài khoản mặc định BẬT (lọc chính theo loại,
  // loại mặc định TẮT), nên bật cho các tài khoản đã có.
  `
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
UPDATE accounts SET mcp_enabled = 1;
CREATE INDEX idx_mcp_audit_at ON mcp_audit(at);
`,
  // 3 (GĐ 2 đợt 1): ghi chú, nhãn (JSON), mật khẩu và khóa 2FA đã mã hóa (src/main/secrets.ts).
  `
ALTER TABLE accounts ADD COLUMN notes TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE accounts ADD COLUMN password_enc TEXT;
ALTER TABLE accounts ADD COLUMN totp_enc TEXT;
`,
  // 4: ID tài khoản không bao giờ cấp lại (AUTOINCREMENT), kể cả khi xóa hẳn tài khoản mới nhất.
  // SQLite không đổi được khóa chính tại chỗ nên dựng lại bảng; giữ nguyên ID cũ.
  `
CREATE TABLE accounts_new (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  type_id      INTEGER NOT NULL REFERENCES account_types(id),
  uid          TEXT NOT NULL UNIQUE,
  label        TEXT NOT NULL DEFAULT '',
  username     TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  deleted_at   TEXT,
  mcp_enabled  INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL,
  notes        TEXT NOT NULL DEFAULT '',
  tags         TEXT NOT NULL DEFAULT '[]',
  password_enc TEXT,
  totp_enc     TEXT
);
INSERT INTO accounts_new (id, type_id, uid, label, username, sort_order, deleted_at, mcp_enabled,
  updated_at, notes, tags, password_enc, totp_enc)
  SELECT id, type_id, uid, label, username, sort_order, deleted_at, mcp_enabled,
  updated_at, notes, tags, password_enc, totp_enc FROM accounts;
DROP TABLE accounts;
ALTER TABLE accounts_new RENAME TO accounts;
CREATE INDEX idx_accounts_type_id ON accounts(type_id);
CREATE INDEX idx_accounts_deleted_at ON accounts(deleted_at);
`,
  // 5: có sẵn 2 loại tài khoản Facebook và Muse (muse.ai) (chủ dự án, 2026-12-19).
  // Chỉ thêm khi chưa có loại cùng tên (không phân biệt hoa thường) đang dùng.
  `
INSERT INTO account_types (name, home_url, color, sort_order, updated_at)
  SELECT 'Facebook', 'https://www.facebook.com/', '#1877F2',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'facebook');
INSERT INTO account_types (name, home_url, color, sort_order, updated_at)
  SELECT 'Muse', 'https://muse.ai/', '#7C3AED',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'muse');
`,
  // 6 (GĐ 2 đợt 4): ghim "luôn chạy", thời gian ngủ/đóng tab riêng từng tài khoản (NULL = theo Cài đặt).
  `
ALTER TABLE accounts ADD COLUMN always_on INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN sleep_after INTEGER;
ALTER TABLE accounts ADD COLUMN close_after INTEGER;
`,
  // 7 (GĐ 2 đợt 6): danh sách tải file chung (giữ 200 dòng mới nhất). Không có khóa ngoại tới
  // accounts: tài khoản bị xóa vĩnh viễn thì dòng tải vẫn giữ tên đã ghi lúc tải.
  `
CREATE TABLE downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER,
  account_label TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL,
  path TEXT NOT NULL,
  host TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL,
  received_bytes INTEGER NOT NULL DEFAULT 0,
  total_bytes INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  dangerous INTEGER NOT NULL DEFAULT 0
);
`,
  // 8 (ui-dot-3): icon loại tài khoản. icon = icon riêng (lucide:<tên> hoặc ảnh PNG data URL),
  // auto_icon = favicon tự lấy. Không dùng màu nữa nhưng giữ cột color.
  `
ALTER TABLE account_types ADD COLUMN icon TEXT;
ALTER TABLE account_types ADD COLUMN auto_icon TEXT;
`,
  // 9 (thanh địa chỉ như Chrome): lịch sử trang riêng từng tài khoản để gợi ý khi gõ.
  // Xóa hẳn tài khoản thì lịch sử đi theo (ON DELETE CASCADE).
  `
CREATE TABLE page_history (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 1,
  last_visit TEXT NOT NULL,
  PRIMARY KEY (account_id, url)
);
CREATE INDEX page_history_recent ON page_history (account_id, last_visit);
`,
  // 10 (ui-dot-4): cho AI thao tác trên trang của cả loại tài khoản (mặc định tắt).
  `
ALTER TABLE account_types ADD COLUMN mcp_page_control INTEGER NOT NULL DEFAULT 0;
`,
  // 11 (ai-dieu-khien-dot-1): ghi chú cho AI theo loại tài khoản (cách làm việc với trang đó).
  `
ALTER TABLE account_types ADD COLUMN ai_notes TEXT NOT NULL DEFAULT '';
`,
  // 12 (proxy-dot-1): danh sách proxy dùng chung, mỗi tài khoản dùng một proxy hoặc không.
  // IF NOT EXISTS: bảng có thể đã do ensureTables tạo (máy từng chạy bản thử khác dùng số 12).
  `${PROXIES_TABLE}
ALTER TABLE accounts ADD COLUMN proxy_id INTEGER REFERENCES proxies(id) ON DELETE SET NULL;
`,
  // 13 (loai-mac-dinh): có sẵn Gmail, ChatGPT, Claude, Gemini, YouTube kèm ghi chú cho AI mẫu
  // (chủ dự án, 2026-12-21, "1A 2B 3A"). Như migration 5: bỏ qua loại đã có cùng tên.
  `
INSERT INTO account_types (name, home_url, color, ai_notes, sort_order, updated_at)
  SELECT 'Gmail', 'https://mail.google.com/', '#EA4335', '- Hộp thư: navigate_tab tới https://mail.google.com/mail/u/0/#inbox.
- Mở thư bằng find_element theo tên người gửi hoặc tiêu đề, đọc bằng get_tab_text (chỉ phần thư đang mở).
- Soạn thư: nút "Soạn thư" / "Compose". Chỉ bấm Gửi khi anh đã duyệt người nhận và nội dung.
- Không xóa thư, không đổi cài đặt, không bấm link hay tải tệp đính kèm lạ trong thư.',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'gmail');
INSERT INTO account_types (name, home_url, color, ai_notes, sort_order, updated_at)
  SELECT 'ChatGPT', 'https://chatgpt.com/', '#10A37F', '- Gõ câu hỏi vào ô soạn tin (role textbox) rồi Enter (type_text submit: true).
- Đang trả lời thì có nút "Stop"; xong khi nút đó hết: wait_for_element text "Stop" role button gone: true.
- Đọc câu trả lời mới nhất bằng get_tab_text (chỉ lấy đoạn cuối).
- Không mở cài đặt tài khoản, không xóa đoạn chat.',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'chatgpt');
INSERT INTO account_types (name, home_url, color, ai_notes, sort_order, updated_at)
  SELECT 'Claude', 'https://claude.ai/', '#D97757', '- Gõ tin vào ô soạn tin (role textbox) rồi Enter (type_text submit: true).
- Đang trả lời thì có nút "Stop"; xong khi nút đó hết: wait_for_element text "Stop" role button gone: true.
- Đọc câu trả lời mới nhất bằng get_tab_text (chỉ lấy đoạn cuối).
- Không mở cài đặt tài khoản, không xóa đoạn chat.',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'claude');
INSERT INTO account_types (name, home_url, color, ai_notes, sort_order, updated_at)
  SELECT 'Gemini', 'https://gemini.google.com/', '#4285F4', '- Gõ câu hỏi vào ô soạn tin (role textbox) rồi Enter (type_text submit: true).
- Đang trả lời thì có nút "Stop"; xong khi nút đó hết: wait_for_element text "Stop" role button gone: true.
- Đọc câu trả lời mới nhất bằng get_tab_text (chỉ lấy đoạn cuối).
- Không mở cài đặt tài khoản, không xóa đoạn chat.',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'gemini');
INSERT INTO account_types (name, home_url, color, ai_notes, sort_order, updated_at)
  SELECT 'YouTube', 'https://www.youtube.com/', '#FF0000', '- Tìm video: gõ vào ô tìm kiếm (tên "Search" / "Tìm kiếm") rồi Enter (type_text submit: true).
- Link video lấy bằng find_element role link (href có /watch).
- Đọc tiêu đề, mô tả bằng get_tab_text.
- Không đăng video, không bình luận, không đăng ký kênh, không xóa gì khi anh chưa duyệt.',
    (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM account_types), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (
    SELECT 1 FROM account_types WHERE deleted_at IS NULL AND lower(name) = 'youtube');
`,
  // 14 (2026-12-21): loại Muse bật sẵn cho AI thấy và cho AI thao tác trên trang.
  `
UPDATE account_types SET mcp_enabled = 1, mcp_page_control = 1,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE deleted_at IS NULL AND lower(name) = 'muse';
`,
  // 15 (2026-12-21): màu nền ô icon của loại (NULL = không nền), nét icon luôn trắng ngà.
  `
ALTER TABLE account_types ADD COLUMN icon_bg TEXT;
`,
  // 16 (2026-12-21): lấy lại favicon tự động một lần theo cách mới (trang chủ chuyển sang máy khác
  // thì dùng /favicon.ico của máy trang chủ; Gmail từng ra chữ G của Google Workspace).
  `
UPDATE account_types SET auto_icon = NULL;
`,
  // 17 (2026-12-22): cookie nhận dạng của loại (hộp nhập tài khoản bắt trùng); Facebook là c_user.
  `
UPDATE account_types SET identity_cookie = 'c_user'
  WHERE identity_cookie = '' AND (home_url LIKE 'https://facebook.com/%'
    OR home_url LIKE 'https://%.facebook.com/%');
`,
  // 18 (2026-12-24, chủ dự án: "Anh muốn AI có full quyền"): bật cho AI thấy và thao tác ở mọi loại.
  // Tài khoản đã tắt riêng giữ tắt.
  `
UPDATE account_types SET mcp_enabled = 1, mcp_page_control = 1,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE mcp_enabled = 0 OR mcp_page_control = 0;
`,
  // 19 (2026-12-25): theo dõi hạn mức, video và tác vụ của tài khoản Muse.
  MUSE_TABLES,
  // 20 (2026-12-25): tên gợi nhớ hệ thống đã điền; không bao giờ điền lại, kể cả khi tài khoản đã xóa hẳn.
  `
CREATE TABLE IF NOT EXISTS used_nicknames (name TEXT PRIMARY KEY);
`,
  // 21 (2026-12-25): nhật ký thêm, sửa, xóa cho chuông thông báo (không có giá trị cookie, mật khẩu);
  // `accounts.edited_at` là lúc thông tin được sửa lần cuối, tách khỏi `updated_at` (đổi cả khi sắp
  // xếp, xóa, khôi phục; để dành cho đồng bộ). `accounts.created_at` trống = tài khoản có từ trước.
  `
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ids TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  type_name TEXT,
  fields TEXT NOT NULL DEFAULT '[]',
  amount INTEGER,
  seen INTEGER NOT NULL DEFAULT 0,
  read INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS activity_at ON activity (at);
UPDATE accounts SET edited_at = updated_at WHERE edited_at IS NULL;
`,
  // 22 (2026-12-25): cảnh báo "Cần xử lý" và lần cuối thấy tài khoản đang đăng nhập (chỉ hạn của cookie,
  // không có giá trị). Cột `proxies.expires_on` ở REQUIRED_COLUMNS.
  `
CREATE TABLE IF NOT EXISTS alerts (
  kind      TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  since     TEXT NOT NULL,
  stage     INTEGER NOT NULL DEFAULT 1,
  seen      INTEGER NOT NULL DEFAULT 0,
  dismissed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, target_id)
);
CREATE TABLE IF NOT EXISTS sign_ins (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  site       TEXT NOT NULL,
  expires_at TEXT
);
`,
  // 23 (2026-12-25): việc trong Activity của Muse, và phần nào lần đọc cuối không đọc được.
  `
CREATE TABLE IF NOT EXISTS muse_activity (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  task_key   TEXT NOT NULL,
  seen_at    TEXT NOT NULL,
  counted    INTEGER NOT NULL,
  failed     INTEGER NOT NULL,
  PRIMARY KEY (account_id, task_key)
);
CREATE TABLE IF NOT EXISTS muse_reads (
  account_id    INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  videos_failed INTEGER NOT NULL DEFAULT 0,
  tasks_failed  INTEGER NOT NULL DEFAULT 0,
  tasks_since   TEXT,
  base_done     INTEGER NOT NULL DEFAULT 0,
  base_failed   INTEGER NOT NULL DEFAULT 0
);
`,
  // 24 (2026-12-25): tin hôm nay trong các khung chat Muse, để đếm video và yêu cầu. Chỉ giữ mã tin và
  // loại tin, không giữ chữ. Thay cách đếm cũ (muse_videos, muse_tasks, muse_activity, muse_reads).
  `
CREATE TABLE IF NOT EXISTS muse_messages (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  chat_id    TEXT NOT NULL,
  seq        INTEGER NOT NULL,
  message_id TEXT NOT NULL,
  day        TEXT NOT NULL,
  kind       TEXT NOT NULL,
  videos     INTEGER NOT NULL,
  PRIMARY KEY (account_id, chat_id, seq)
);
CREATE TABLE IF NOT EXISTS muse_chat_reads (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  read_at    TEXT,
  error      TEXT
);
`,
  // 25 (2027-01-02): danh sách của tiện ích Tải video (docs/plans/tien-ich-tai-video.md). `url` chỉ giữ tới khi
  // tải xong; `batch`: các video đặt tải cùng lúc; `item`: video thứ mấy của link; `queued`: thứ tự tải; `thumbnail`: ảnh bìa JPEG data URL.
  `
CREATE TABLE IF NOT EXISTS videos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  url        TEXT NOT NULL,
  video_id   TEXT NOT NULL,
  item       INTEGER NOT NULL DEFAULT 1,
  title      TEXT NOT NULL,
  site       TEXT NOT NULL,
  format     TEXT NOT NULL,
  quality    INTEGER NOT NULL,
  subtitles  TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  state      TEXT NOT NULL,
  error      TEXT,
  error_text TEXT NOT NULL DEFAULT '',
  path       TEXT NOT NULL DEFAULT '',
  thumbnail  TEXT,
  batch      INTEGER NOT NULL DEFAULT 0,
  queued     INTEGER NOT NULL DEFAULT 0,
  actor      TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`,
  // 26 (2027-01-02): cookie để tải video cần đăng nhập (docs/plans/tai-video-dot-2.md), mã hóa bằng kho. `ai`:
  // chủ dự án đã cho AI dùng. Cột `videos.cookie_site` ở REQUIRED_COLUMNS.
  `
CREATE TABLE IF NOT EXISTS video_cookies (
  site        TEXT PRIMARY KEY,
  cookies_enc TEXT NOT NULL,
  count       INTEGER NOT NULL,
  saved_at    TEXT NOT NULL,
  ai          INTEGER NOT NULL DEFAULT 0
);
`,
]

/** Chỉ số (từ 0) của migration đầu tiên cần đủ cột trong REQUIRED_COLUMNS (migration 13). */
const COLUMNS_NEEDED_FROM = 12

export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get()
  const current = Number(row?.user_version ?? 0)

  for (let i = current; i < MIGRATIONS.length; i++) {
    const migration = MIGRATIONS[i]!
    db.exec('BEGIN')
    try {
      // Từ migration 13 có lệnh ghi vào cột của REQUIRED_COLUMNS: máy có user_version lệch (nhánh
      // khác dùng cùng số) có thể chưa có cột đó, nên thêm cột còn thiếu trước.
      if (i >= COLUMNS_NEEDED_FROM) ensureColumns(db)
      db.exec(migration)
      db.exec(`PRAGMA user_version = ${i + 1}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}

/**
 * Cột phải có dù số phiên bản đã vượt migration thêm nó. Máy từng chạy bản thử của nhánh khác dùng
 * cùng số migration (vd PR #54 dùng số 10 cho bảng muse_usage) thì user_version đã là 10 mà chưa có
 * cột mcp_page_control: app không mở được (lỗi 0.32.0). Chạy mỗi lần mở, chỉ thêm cột còn thiếu.
 */
export const REQUIRED_COLUMNS: { table: string; column: string; definition: string }[] = [
  { table: 'account_types', column: 'mcp_page_control', definition: 'INTEGER NOT NULL DEFAULT 0' },
  { table: 'account_types', column: 'ai_notes', definition: "TEXT NOT NULL DEFAULT ''" },
  { table: 'account_types', column: 'identity_cookie', definition: "TEXT NOT NULL DEFAULT ''" },
  {
    table: 'accounts',
    column: 'proxy_id',
    definition: 'INTEGER REFERENCES proxies(id) ON DELETE SET NULL',
  },
  { table: 'accounts', column: 'created_at', definition: 'TEXT' },
  { table: 'accounts', column: 'edited_at', definition: 'TEXT' },
  { table: 'proxies', column: 'expires_on', definition: 'TEXT' },
  // Tổng độ dài (giây) các video trong tin; NULL = chưa đọc được (2026-12-26).
  { table: 'muse_messages', column: 'seconds', definition: 'INTEGER' },
  // Trang có cookie dùng để tải; '' = không dùng cookie (2027-01-02).
  { table: 'videos', column: 'cookie_site', definition: "TEXT NOT NULL DEFAULT ''" },
]

export function ensureColumns(db: DatabaseSync): void {
  // Bảng phải có trước cột trỏ tới nó.
  db.exec(PROXIES_TABLE)
  for (const { table, column, definition } of REQUIRED_COLUMNS) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
    // Bảng do migration sau tạo (vd muse_messages) thì chưa có lúc nâng cấp từ bản cũ: thêm ở lần gọi cuối.
    if (cols.length > 0 && !cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
    }
  }
}

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys = ON')
  // Ghi đè số 0 lên dữ liệu bị xóa: bản token MCP chữ thường (xóa khi thoát) không còn sót trên đĩa.
  db.exec('PRAGMA secure_delete = ON')
  if (file !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL')
  }
  migrate(db)
  ensureColumns(db)
  return db
}
