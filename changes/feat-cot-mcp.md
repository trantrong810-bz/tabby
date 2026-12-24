---
bump: minor
---

## User

- Quản lý tài khoản có thêm cột "Cho AI sử dụng (MCP)": tick hoặc bỏ tick để cho hay không cho AI sử dụng từng tài khoản, tài khoản mới được tick sẵn
- Chuột phải vào các tài khoản đang chọn để cho hoặc không cho AI sử dụng cùng lúc
- Chữ (i) cạnh tên cột nhắc rằng AI không đọc được thông tin đăng nhập đã lưu và chỉ điều khiển theo chỉ định của bạn
- Màn "Tài khoản agent được thấy" trong Cài đặt giờ là bảng theo loại tài khoản, gọn hơn; bấm vào ghi chú cho AI để xem hết và sửa

## Developer

- Add the `mcp` account column (toggle via `setAccountMcp`, sortable, locked while the type is off) and insert it once into saved column sets (`addMcpColumnOnce`)
- Add `onSetMcp` to the accounts context menu and a shared `InfoTip` component
- Turn `McpScope` into a per-type table with an expandable AI notes row; drop the per-account list and the `accounts` prop of `McpScreen`
- Add `scripts/e2e/cot-mcp-shots.mjs`; MCP tools and scope filtering are unchanged
