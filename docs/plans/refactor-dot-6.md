# Refactor đợt 6: tài liệu

Kế hoạch tổng: `docs/plans/refactor.md`. Chủ dự án 2026-12-30: "Em làm đợt 6 trong thread mới cho anh luôn nhé".

**Mục tiêu:** mỗi phiên đọc ít hơn mà tìm đúng chỗ sửa nhanh hơn. Không đụng code của app.

## Việc

1. Chuyển nguyên văn nhật ký các đợt từ `CLAUDE.md` sang `docs/lich-su.md`, xếp theo ngày; `CLAUDE.md` còn mục trạng thái ngắn.
2. `docs/so-do-module.md`: toàn cảnh, quy ước tên file, các cụm, bảng "muốn làm thì sửa ở đâu".
3. Quy tắc giữ hai file này đúng: `docs/quy-tac-lam-viec.md` mục 2.
4. Soát danh sách file chỉ Claude được sửa: ba file có ghi ở đầu nhưng sót trong danh sách (`account-import.ts`, `account-export.ts`, `metrics.ts`). Thêm vào, kèm test để không sót nữa.

Phiên chính làm hết: dời chữ bằng script, không cần subagent; DeepSeek đang tạm dừng.

## Kết quả

- `CLAUDE.md` 23,6 → khoảng 13 KB. Nhật ký giữ nguyên từng dòng (so bằng script), chỉ dòng 2026-12-19 nằm lạc cuối danh sách được đưa về đúng ngày.
- Mọi tên file trong sơ đồ đã đối chiếu với `git ls-files`.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ có tài liệu và danh sách file bảo vệ.
