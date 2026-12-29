# Chiến lược dùng Claude + DeepSeek + Superpowers + Code-graph cho giai đoạn 1

Cập nhật: 2026-12-18 · Trạng thái: đang áp dụng từ giai đoạn 1.

Mục tiêu: DeepSeek viết phần lớn code, Claude chỉ làm những việc quyết định chất lượng (thiết kế, phần bảo mật, review), và chất lượng được giữ bằng **kế hoạch chi tiết + test + review theo diff**, không phải bằng việc Claude đọc lại toàn bộ code.

**Bắt buộc, có chốt tự động** (chủ dự án, 2026-12-22): commit có code mà không có dòng `DeepSeek:` thì hook `commit-msg` và CI chặn. Quy tắc ngắn ở đầu `CLAUDE.md`; logic ở `scripts/checks/deepseek-trailer.mjs`. Danh sách file chỉ Claude được sửa đang áp dụng nằm ở `CLAUDE.md` và `scripts/ds-task.mjs`, test giữ hai nơi khớp nhau.

## 1. Nguyên tắc chia việc

| Ai | Làm gì | Vì sao |
|---|---|---|
| **Claude** (thread này) | Viết spec + kế hoạch từng đợt (Superpowers `brainstorming`, `writing-plans`); viết trước các *hợp đồng*: kiểu TypeScript, kênh IPC, schema tool MCP; tự viết code nhạy cảm bảo mật; review diff cuối mỗi đợt | Kế hoạch càng cụ thể thì model rẻ làm càng đúng. Lỗi cách ly phiên hay lộ MCP là lỗi đắt nhất |
| **DeepSeek** (Claude Code chạy nền, ưu tiên trên máy chủ dự án, trỏ sang API DeepSeek) | Thực hiện kế hoạch bằng `subagent-driven-development` + `test-driven-development`: viết test trước, viết code, tự chạy lint/typecheck/test tới khi xanh, commit từng task | Phần việc nhiều token nhất (đọc file, sửa, chạy test lặp lại) rơi vào model rẻ |
| **Code-graph** | Bản đồ code (module, ai gọi ai, ranh giới bảo mật), dựng bằng DeepSeek, cập nhật cuối mỗi đợt | Claude và DeepSeek đọc bản đồ + diff thay vì đọc cả repo |

**File chỉ Claude được sửa** (ghi vào CLAUDE.md để DeepSeek không đụng): `src/main/partitions.ts`, phần `setWindowOpenHandler`/quyền trong `tabs.ts`, `src/preload/index.ts`, kiểm tra đầu vào trong `ipc.ts`, `src/main/mcp/server.ts` (token, chỉ nghe 127.0.0.1), lọc quyền trong `mcp/tools.ts`, `mcp/approval.ts`, che dữ liệu trong `mcp/audit.ts`.

## 2. Vòng làm việc mỗi đợt

1. **Claude**: viết `docs/plans/gd1-dot-N.md`. Mỗi task 2–5 phút làm: file nào, hàm/kiểu nào (đã có sẵn chữ ký), test nào phải fail trước, lệnh kiểm tra, điều kiện xong. Claude đẩy kế hoạch + file hợp đồng lên nhánh.
2. **Claude** giao kế hoạch cho DeepSeek (mục 5), ưu tiên chạy trên máy chủ dự án. Chủ dự án không phải thao tác gì.
3. **DeepSeek**: làm từng task theo TDD, mỗi task một commit; không được báo xong nếu `npm run lint && npm run typecheck && npm test` chưa xanh (`verification-before-completion`).
4. **Claude**: chỉ đọc `git diff` của đợt + bản đồ code-graph, chạy `code-review` mức medium. Lỗi nhỏ: ghi danh sách sửa cho DeepSeek. Lỗi bảo mật/kiến trúc: Claude tự sửa.
5. Anh chạy thử phần kiểm tra được của đợt (bảng ở mục 3), rồi sang đợt sau.

## 3. Chia đợt cho kế hoạch 10 ngày

| Đợt | Nội dung (theo giai-doan-1.md) | Claude | DeepSeek |
|---|---|---|---|
| 1 | Khung electron-vite + React + TS, i18next, lint/test | Kế hoạch, chọn cấu hình strict TS/ESLint/Vitest, `.gitignore` có `.env` | Dựng toàn bộ khung, vi.json/en.json |
| 2 | SQLite, IPC, CRUD loại/tài khoản, thanh bên | Schema + kiểu + hợp đồng IPC, kiểm tra đầu vào | `db.ts` + test, handler IPC, Sidebar, tìm kiếm |
| 3–4 | Tab, partition, popup/OAuth, quyền, user agent | **Tự viết** partition, window-open, quyền, UA; test cách ly | TabBar, AddressBar, lùi/tiến/tải lại, đóng tab |
| 5 | Đo RAM + CSV | Review | `metrics.ts`, MetricsPanel, nút "Mở N tab thử", xuất CSV |
| 6–7 | MCP server, tool, duyệt xóa, nhật ký | **Tự viết** transport, token, lọc quyền, hộp duyệt, che dữ liệu nhật ký; schema mọi tool | Thân các tool list/create/tab/đọc trang theo schema; màn xem nhật ký |
| 8 | Cầu nối `--mcp-stdio`, Cài đặt MCP | **Tự viết** cầu nối (chuyển token) và đoạn cấu hình Claude Desktop | — |
| R1 | Quy trình phiên bản: fragment, `npm run release`, `release:check` trong CI | **Tự viết** toàn bộ | — |
| R2 | Đóng gói NSIS (electron-builder), workflow phát hành sau merge | **Tự viết** toàn bộ | — |
| R3 | Tự cập nhật (electron-updater) + màn "Có gì mới" | **Tự viết** main/IPC/preload và giao diện (nhỏ) | — |
| 9 | Hướng dẫn thử | Review lần cuối toàn giai đoạn (`requesting-code-review`) | `huong-dan-thu-gd1.md` |

Code-graph: dựng lần đầu cuối đợt 2 (lúc đã có khung thật), cập nhật cuối đợt 4, 7, 9. Dựng sớm hơn thì không có gì để vẽ.

## 4. Mẹo tiết kiệm token Claude

- Claude không đọc cả file, chỉ đọc diff + bản đồ; không tự chạy vòng lặp test (DeepSeek chạy).
- Hợp đồng viết trước = DeepSeek ít đoán sai = ít vòng review.
- Test là "hợp đồng chất lượng": review của Claude tập trung vào test có kiểm đúng điều cần kiểm không.
- CLAUDE.md ngắn gọn, có mục "file chỉ Claude sửa" và lệnh kiểm tra chuẩn, để cả hai model nạp ít ngữ cảnh.
- Trao đổi giữa hai bên qua file trong repo (kế hoạch, danh sách sửa) và commit, không qua chat dài.

Ước lượng thô (chưa đo): Claude chiếm khoảng 20–30% token so với để Claude làm hết; sẽ đo lại sau đợt 1–2 và chỉnh tỉ lệ.

## 5. Nơi làm việc và chạy DeepSeek

**Ưu tiên môi trường local** (chủ dự án quyết định 2026-12-18), miễn đáp ứng: (1) điều khiển được từ điện thoại, (2) đổi sang tài khoản Claude khác lúc nào cũng làm tiếp được.

1. **Chính: máy Windows của chủ dự án.** Claude mở phiên **Remote Control** chạy Claude Code trong `D:\dev\tabby`. Chủ dự án nhắn trong thread dự án (máy tính hoặc điện thoại); phiên trên máy làm và báo lại. Chạy và test app trên Windows thật (giao diện, đo RAM). DeepSeek chạy trong phiên đó bằng khóa ở `D:\dev\tabby\.env` (cách chạy ở dưới). Điều kiện: máy bật, app Claude đang mở.
2. **Dự phòng: cloud** khi máy tắt hoặc không kết nối được (khóa trong biến môi trường của cloud environment, host `api.deepseek.com` đã được cho phép).
3. **Đổi tài khoản Claude:** mọi thứ nằm trong repo GitHub (code, `docs/plans/`, `docs/quyet-dinh.md`, CLAUDE.md); mỗi đợt kết thúc bằng PR đã gộp, nên tài khoản mới chỉ cần mở repo hoặc `D:\dev\tabby`.

Lệnh giao việc cho DeepSeek (chạy nền, Claude Code trỏ sang cổng tương thích Anthropic của DeepSeek):

Trên Windows (PowerShell, trong `D:\dev\tabby`):
```powershell
# Chạy từ trong app Claude desktop: bỏ biến đăng nhập Claude của phiên cha, không thì DeepSeek báo 401
Get-ChildItem env: | Where-Object { $_.Name -match '^(CLAUDE|ANTHROPIC)' } | ForEach-Object { Remove-Item "env:$($_.Name)" }
$k = ((Get-Content .env | Where-Object { $_ -match '^DEEPSEEK_API_KEY=' }) -replace '^DEEPSEEK_API_KEY=', '').Trim('"')
$env:ANTHROPIC_BASE_URL = 'https://api.deepseek.com/anthropic'; $env:ANTHROPIC_AUTH_TOKEN = $k; $env:ANTHROPIC_API_KEY = ''
$env:ANTHROPIC_MODEL = 'deepseek-flash'; $env:ANTHROPIC_SMALL_FAST_MODEL = 'deepseek-flash'
claude -p "Dùng superpowers:subagent-driven-development thực hiện docs/plans/gd1-dot-N.md" --permission-mode bypassPermissions --strict-mcp-config
```

Trên cloud (bash):
```bash
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic ANTHROPIC_AUTH_TOKEN="$DEEPSEEK_API_KEY" ANTHROPIC_API_KEY= \
ANTHROPIC_MODEL=deepseek-flash ANTHROPIC_SMALL_FAST_MODEL=deepseek-flash \
claude -p "Dùng superpowers:subagent-driven-development thực hiện docs/plans/gd1-dot-N.md" --permission-mode bypassPermissions --strict-mcp-config
```

- Model (theo `GET /models` ngày 2026-12-18): **chỉ dùng `deepseek-flash`** (chủ dự án chốt 2026-12-18), không dùng `deepseek-v4-pro`. Kiểm tra lại danh sách model khi bắt đầu mỗi giai đoạn.
- Không in khóa ra log hay ghi vào file nào khác.
- Hết số dư DeepSeek thì lệnh dừng với `402 Insufficient Balance`; Claude làm tiếp phần còn lại và ghi vào báo cáo.

- Trên cloud, `scripts/ds-task.mjs` chạy thẳng được (kiểm tra 2026-12-22): khóa có trong biến môi trường, `api.deepseek.com` nằm trong danh sách mạng cho phép, script tự bật proxy của môi trường. Bị chặn mạng thì xin mở lại địa chỉ đó hoặc chạy trên máy chủ dự án, không bỏ qua DeepSeek.

## 5a. Chạy DeepSeek Flash tiết kiệm mà giữ chất lượng (áp dụng từ đợt 3)

Bài học đợt 2: chạy V4-Pro, kiểu "mỗi task một subagent + subagent review", vào giờ cao điểm, làm tiêu hết số dư khi mới xong 4/7 task. Từ đợt 3:

**Chất lượng do Claude khóa trước, không trông vào model rẻ:**
1. Claude viết sẵn **test cho từng task** (file `*.test.ts(x)` commit trước, đang đỏ) và **chữ ký hàm/props/kiểu**. DeepSeek chỉ việc viết phần thân cho tới khi test xanh. Test là hợp đồng chất lượng.
2. Kế hoạch ghi rõ file nào được sửa trong mỗi task; script kiểm tra tự động: lint + typecheck + test + build xanh, và **không file ngoài danh sách bị sửa** (kể cả file test Claude viết sẵn).
3. Claude review diff một lần cuối đợt; phần bảo mật Claude tự viết như cũ.

**Token ít đi:**
4. **Gọi thẳng API DeepSeek bằng `scripts/ds-task.mjs`, không qua agent Claude Code.** Agent phải gửi lại toàn bộ ngữ cảnh (~30.000 token hướng dẫn hệ thống + mọi file đã đọc) ở *mỗi bước*, task 20–30 bước là hàng triệu token; đợt 2 tốn ~11 triệu token vì cả 7 task chạy chung một phiên. Script chỉ gửi **một lần**: luật chung (cố định, được cache) + đoạn `## Task N` của kế hoạch + đúng các file trong `--read`/`--write` (thường 2.000–20.000 token). DeepSeek trả nguyên nội dung file; script ghi file, chạy prettier/eslint/typecheck/test của task, đỏ thì gửi lỗi đã cắt ngắn để sửa.
   ```powershell
   node scripts/ds-task.mjs --plan docs/plans/gd1-dot-3.md --task 2 --write <file sửa>,<file sửa> --read <file chỉ đọc> --test <file test>
   ```
   - Mỗi task tối đa 3 lần gọi, đều bằng `deepseek-flash`, trần 150.000 token; quá thì dừng, Claude làm nốt. `--dry-run` in ra đúng phần sẽ gửi để kiểm tra.
   - Script từ chối ghi file ngoài `--write`, ngoài repo, hoặc file chỉ Claude được sửa. Khóa đọc từ `.env`, không in ra.
   - Vì vậy mỗi task trong kế hoạch **phải ghi rõ** danh sách file được sửa, file cần đọc và file test.
   - Task giao diện (`src/renderer/`): thêm `.claude/skills/tabby-ui/SKILL.md` vào `--read` để DeepSeek theo đúng token và mẫu component.
   - **Bài học UI đợt 1 (2026-12-19, tốn ~0,03 USD vô ích):** (a) **không đưa file lớn vào `--write`** (quá ~25 KB như `styles.css`, `App.tsx`, `i18n/*.json`): DeepSeek phải trả lại nguyên file, vượt trần token mỗi lần trả lời (16.000 lúc đó; 32.000 từ 2026-12-25, vì phần suy nghĩ của DeepSeek cũng tính vào trần này) → file bị cắt, 3 lần gọi đều hỏng. Phần nối dây trong file lớn (thêm khóa i18n, CSS, truyền prop trong App) Claude tự làm; (b) **mỗi task phải có `--test`**: không có thì script chạy cả bộ test, gồm test hợp đồng đang đỏ của task khác → task không bao giờ xanh; (c) **chạy `--dry-run` trước** để xem phần gửi đi và cỡ token; (d) **không giao việc quá nhỏ** (sửa vài dòng, đổi class): Claude tự sửa, rẻ hơn một lần gọi.
   - **Bài học 0.69.0 (2026-12-29, chủ dự án: "Mày dùng model nào của deepseek mà tốn thế")**: 342.000 token, khoảng 0,25 USD cho 6 task; gần một nửa (158.000) mất trắng ở task 1.
     - **Chia task nhỏ.** Task 1 gộp 10 thay đổi trong một class (đề bài 3.800 ký tự). Cả 3 lần DeepSeek dùng hết 32.000 token đầu ra mà không trả về file nào. Các task xong đều có đề bài dưới 2.700 ký tự, một việc rõ ràng. Class có nhiều trạng thái, nhiều việc chạy xen kẽ thì tách 2–3 task hoặc Claude viết.
     - **Hết trần mà không có code thì dừng ngay**: `out 32000` kèm `no files in answer` thì đừng để script gọi lại, lần sau cũng vậy. Chia nhỏ đề bài rồi mới chạy lại. Ở task 1 làm vậy đỡ được khoảng 105.000 token.
     - **Xem số dư trước khi bắt đầu** (`GET /user/balance`). Một đợt cỡ này cần ít nhất 0,5 USD; thiếu thì báo chủ dự án nạp trước, đừng để hết giữa đợt (task 6 dở dang, mất thêm 54.000 token).
     - **Tránh giờ cao điểm** (dòng 6 dưới đây): đợt này chạy lúc 15h thứ Ba nên bị tính giá gấp đôi.
     - Token đầu ra, gồm cả suy nghĩ, chiếm khoảng 60%. Cắt bớt file đọc chỉ giảm phần nhỏ; đề bài ngắn và rõ mới giảm nhiều.
5. Model `deepseek-flash`. Task hỏng (kiểm tra đỏ) → chạy lại 1 lần với lỗi đính kèm → vẫn hỏng thì Claude làm. Không dùng `deepseek-v4-pro`.
6. Chạy **ngoài giờ cao điểm** của DeepSeek khi được (giờ cao điểm giá gấp đôi: 8h–11h và 13h–17h thứ 2–6, giờ Việt Nam, theo trang giá DeepSeek ngày 2026-12-18).
7. Ghi số dư trước và sau mỗi đợt (`GET https://api.deepseek.com/user/balance`) và token từng lần gọi (script ghi vào `%TEMP%\ds-usage.csv`: cache hit, miss, output) vào báo cáo đợt, để chủ dự án thấy chi phí thật.

## 6. Git, changelog và ghi chú phát hành

- Mọi bên theo `docs/quy-dinh-git.md` và `docs/conventions/release-conventions.md`: nhánh `<loại>/<mô-tả>`, Conventional Commits tiếng Anh, PR gộp bằng merge commit, CI bắt buộc xanh.
- DeepSeek điền mục "Ghi chú cho người dùng" trong mô tả PR.
- `CHANGELOG.md` và `RELEASE_NOTES.md` do `npm run release` ghi từ fragment `changes/<nhánh>.md`. Trong fragment, Claude viết `## Developer`; **ChatGPT** soạn `## User` (đỡ token cho Claude) theo `docs/prompts/fragment-user-chatgpt.md`. Cách chạy: Claude điều khiển ChatGPT trên Chrome của chủ dự án bằng Claude in Chrome (gõ prompt thành một dòng, đọc kết quả dạng chữ), đối chiếu rồi dán vào fragment.

## 7. An toàn

- `.env` phải có trong `.gitignore` (kiểm tra ở đợt 1). Khóa chỉ nằm ở `.env` trên máy chủ dự án và biến môi trường của cloud environment; không ghi vào file, log hay commit.
- Code gửi sang máy chủ DeepSeek. Không đưa dữ liệu thật (cookie, tên đăng nhập, file `data.db`) vào phiên DeepSeek; test dùng dữ liệu giả.
- DeepSeek không được sửa các file trong danh sách "chỉ Claude"; nếu diff có đụng, Claude từ chối đợt đó.
