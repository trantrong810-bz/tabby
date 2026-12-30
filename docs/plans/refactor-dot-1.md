# Refactor đợt 1: tách `styles.css`

Kế hoạch tổng: `docs/plans/refactor.md`. Nhánh `refactor/split-styles`, một PR, bản patch.

**Mục tiêu:** `src/renderer/src/styles.css` (6.358 dòng) thành các file nhỏ trong `src/renderer/src/styles/`, mỗi vùng giao diện một file, giao diện không đổi.

## Cách làm

- Cắt theo dòng, giữ nguyên thứ tự: `styles.css` chỉ còn danh sách `@import`. Luật sau đè luật trước, nên thứ tự là một phần của kiểu.
- Các test đọc CSS dùng chung `readStyles()` ở `scripts/checks/read-styles.ts`. Test mới: mọi file trong `styles/` đều được nạp, đúng một lần.
- Commit riêng: bỏ các class không còn chỗ nào dùng (tìm bằng script, soát tay các tên ghép lúc chạy như `import-status-…`).

## Chia việc

Phiên chính làm hết bằng một script cắt file: việc cắt chỉ là chọn điểm cắt, giao cho subagent chép lại 6.000 dòng thì tốn hơn nhiều.

## Điều kiện xong

- Commit tách: CSS sau build chỉ khác bản cũ ở dòng trống và một chú thích.
- Commit dọn: CSS sau build chỉ mất đúng các luật của class đã bỏ.
- lint, typecheck, test, `npm run e2e` xanh.

## Ảnh hưởng MCP

Không đổi tool nào: chỉ dời CSS.
