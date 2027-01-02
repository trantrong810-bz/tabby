---
bump: minor
---

## User

- Màn Tải video chia hai cột: bên trái dán link, bên phải là danh sách tải có ô tìm và cuộn riêng
- Dán link playlist thì hiện danh sách video để chọn video muốn tải, có ô tìm và nút chọn tất cả
- Hộp Tải về thành bảng: tìm theo tên file, thêm cột ngày, bấm tiêu đề cột để sắp xếp
- Hai danh sách tải có nút lọc theo trạng thái, loại, trang, tài khoản và ngày tải
- Danh sách tải giữ lại mọi mục, không còn giới hạn 200
- Trang hỗ trợ tải video: mỗi trang có icon, hai dòng trang nổi tiếng ở trên cùng, ghi tổng số trang
- AI xem được danh sách video trong playlist và tải đúng những video bạn chọn

## Developer

- Send only changed rows for downloads and videos (`ListChange`), drop the 200-row limits, virtualise the tables
- Add `TransferTable` shared by the downloads dialog and the video list; `removeDownloads` and `removeVideos` take several ids
- Replace `playlist: boolean` with playlist entry ids in `VideoRequest`; fetch playlist thumbnails on demand
- Add `TransferFilters` and `transfer-filter.ts`; with a search or filter on, the clear button removes only the rows shown
- Bundle a sprite of site icons built by `scripts/site-icons.py`
- MCP: `playlist_from`, `playlist_videos`, `popular`; internal program names no longer appear in tool texts
