# Quy định Git cho tabby

Cập nhật: 2026-12-18 · Áp dụng cho mọi người và mọi AI (Claude, DeepSeek) làm trong repo.

## 1. Nhánh

- `main` luôn chạy được và đóng gói được. **Không ai push thẳng vào `main`**; mọi thay đổi đi qua pull request.
- Tên nhánh: `<loại>/<mô-tả-ngắn>`, chữ thường, gạch nối. Ví dụ `feat/sqlite-crud`, `fix/oauth-popup-partition`, `docs/huong-dan-thu`.
- Loại nhánh: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`.
- Đặt tên nhánh theo công việc, kể cả phiên Claude trên web: không dùng tên theo mã thread như `claude/project-thread-...` (chủ dự án, 2026-12-21).
- Mỗi đợt trong `docs/plans/` là một nhánh và một PR. Xong PR thì xóa nhánh.

## 2. Commit: Conventional Commits

Dạng: `<loại>(<phạm vi>): <mô tả>`, viết bằng **tiếng Anh**, thể mệnh lệnh, không quá 72 ký tự, không có dấu chấm cuối.

```
feat(tabs): open each account in its own partition
fix(mcp): reject requests without a valid token
test(db): cover soft delete of account types
```

- Loại: `feat` (tính năng mới), `fix` (sửa lỗi), `perf`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`, `revert`.
- Phạm vi: `db`, `ipc`, `tabs`, `partition`, `ui`, `i18n`, `metrics`, `mcp`, `build`, `docs`.
- Thay đổi phá tương thích (vd đổi cấu trúc `data.db`): thêm `!` (`feat(db)!: ...`) và đoạn `BREAKING CHANGE:` ở thân commit, nói cách chuyển dữ liệu.
- Một commit = một thay đổi có nghĩa, và test phải xanh tại commit đó.
- Thân commit (nếu cần) giải thích **vì sao**, không kể lại diff.
- Commit do AI làm giữ dòng `Co-Authored-By:` của AI đó.
- Commit có code phải có dòng `DeepSeek:` (dạng và mã lý do: `CLAUDE.md`, mục "Bắt buộc"). Hook `commit-msg` và CI kiểm tra.

Lý do chọn tiếng Anh: công cụ (commitlint, sinh changelog, GitHub) và cả hai model làm việc ổn định nhất với tiếng Anh. Phần người đọc (changelog, ghi chú phát hành, mô tả PR, tài liệu) viết tiếng Việt.

## 3. Pull request

- Tiêu đề PR cũng theo Conventional Commits.
- Gộp bằng **Create a merge commit** (không squash, không rebase), để mã commit ghi trong `CHANGELOG.md` vẫn đúng. Commit cuối của nhánh phải là `chore(release): <version>` (xem `docs/conventions/release-conventions.md`).
- Mô tả PR theo mẫu `.github/pull_request_template.md`: Làm gì · Vì sao · Cách kiểm tra · DeepSeek · MCP · **Ghi chú cho người dùng** (1–3 câu tiếng Việt, người dùng nhận thấy gì; ghi "Không" nếu chỉ là việc nội bộ). "Ghi chú cho người dùng" là đầu vào để ChatGPT soạn mục `## User` của fragment.
- Điều kiện gộp: CI xanh (khi đã có CI) + Claude review xong (bắt buộc với PR đụng file bảo mật, xem `docs/chien-luoc-ai.md`).
- **Claude tự tạo PR và tự gộp, không cần hỏi chủ dự án** (chủ dự án quyết định 2026-12-18). Chỉ dừng lại hỏi khi CI đỏ không tự sửa được, hoặc PR có thay đổi phá tương thích dữ liệu.

## 4. Kiểm tra tự động (dựng ở đợt 1)

- **Trên máy**: husky + lint-staged chạy ESLint/Prettier trên file sửa; commitlint chặn commit sai định dạng.
- **CI** (GitHub Actions, `windows-latest`): `npm ci`, lint, typecheck, test, build; trên PR thêm `npm run release:check` và `npm run release:notes -- <version>`. Chạy trên mọi PR.
- **Bí mật**: `.env`, `*.db`, thư mục dữ liệu app nằm trong `.gitignore`; CI chạy gitleaks để chặn khóa API lọt vào commit. Lỡ commit khóa thì coi như khóa đã lộ: tạo khóa mới ngay, rồi mới dọn lịch sử.
- Cấu hình bảo vệ nhánh `main` trên GitHub: bắt buộc PR, bắt buộc CI xanh, cấm force push.

## 5. Phiên bản, changelog và phát hành

Theo **`docs/conventions/release-conventions.md`** (áp dụng từ 2026-12-18, thay mọi quy định cũ về changelog và phiên bản). Tóm tắt:

- Mỗi PR vào `main` ra một phiên bản SemVer `X.Y.Z` mới. PR thêm một fragment `changes/<nhánh>.md` (`bump`, `## User`, `## Developer`), rồi chạy `npm run release` để script tăng version và ghi `CHANGELOG.md` (lập trình viên) và `RELEASE_NOTES.md` (người dùng). Không ai sửa tay ba thứ đó.
- Commit `chore(release): <version>` là commit cuối của nhánh; CI chạy `npm run release:check`.
- Sau khi merge, workflow `release.yml` tự gắn tag `v<version>`. Chỉ khi tăng minor/major (hoặc bản patch có `release: true`, hoặc chạy tay) mới build Windows và tạo GitHub Release, nội dung gộp từ `RELEASE_NOTES.md` của mọi bản kể từ Release trước.
