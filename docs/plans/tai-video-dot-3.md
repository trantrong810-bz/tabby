# Tải video, đợt 3: hai cột, chọn video trong playlist, icon trang, bảng tải về

**Trạng thái: ảnh mẫu đã duyệt (1A 2B 3A, danh sách không giới hạn, 2027-01-02), đang làm.** Nối tiếp `tai-video-dot-2.md`.

## Chủ dự án đã chọn (2027-01-02)

1. **1A**: mọi trang ở hộp "Trang hỗ trợ tải video" có icon đứng trước. Icon thật gom một lần, gói sẵn trong app; không có thì ô chữ cái. Ghi tổng số trang. Trên cùng là **hai dòng** icon các trang nổi tiếng, **không có tiêu đề**, thay cho nhóm "Tabby đã tải thử thật".
2. **2B**: màn Tải video chia **hai cột**: trái là ô dán link và lựa chọn, phải là bảng danh sách tải có ô tìm, cuộn riêng.
3. **3A**: link playlist thì hiện danh sách để chọn, tick sẵn tất cả. Link một video nằm trong playlist thì chỉ tick video đó (Claude chọn).
4. Danh sách tải (video và hộp Tải về) **không giới hạn số dòng**, thay mức 200.
5. Hộp **Tải về** thành bảng: tìm theo tên, thêm cột Ngày, bấm tiêu đề để sắp xếp.
6. "Tên ydl là trong suốt với người dùng": **không hiện tên công cụ bên trong** (yt-dlp, ffmpeg, Deno) ở giao diện, lỗi, thông báo hay câu AI nói lại.

## Cách làm

- **Không giới hạn mà không chậm.** Trước đây mỗi nửa giây main gửi cả danh sách. Nay `src/shared/list-change.ts`: `ListChange<T> = { rows: T[]; gone: number[] }`, main chỉ gửi dòng vừa đổi, giao diện ghép vào (`applyChange`). Danh sách đủ chỉ nạp lúc mở. Bảng chỉ vẽ các hàng đang thấy. Ảnh bìa lưu nhỏ hơn (224 px).
- **Chọn video theo mã, không theo số thứ tự**: playlist có thể đổi giữa lúc xem và lúc tải. `VideoInfo.playlist = { title, videos: PlaylistVideo[], current, cut }`, `VideoRequest.videos: string[] | null`.
- **Lỗi lạ** chỉ hiện câu của Tabby; lời của công cụ nằm ở cột `error_text` và log.
- `src/shared/video-sites.ts`: 12 trang nổi tiếng, tên đẹp, mã trang. Icon: `VideoSiteIcon.tsx`; ảnh gộp ở `src/renderer/src/assets/`, tạo bằng `scripts/site-icons.py`.
- Bảng chung `TransferTable.tsx` cho hộp Tải về và danh sách video: `useRowTable`, `SortableTh`, kéo cột, chọn nhiều, menu chuột phải, nhấp đúp mở file.

## Chia việc

DeepSeek đang tạm dừng (chủ dự án, 2026-12-30), nên không có mục `## Task N`.

| Ai | Phần |
|---|---|
| Phiên chính | `src/shared/*`, `src/main/*`, MCP, ghép các phần, e2e, review |
| Sonnet | `TransferTable.tsx` và hộp Tải về; `VideoPlaylist.tsx`; `VideoSitesDialog.tsx`, theo chữ ký và test viết sẵn |

## Ảnh hưởng MCP

| Tool | Đổi |
|---|---|
| `get_video_info` | Trả danh sách video trong playlist (số thứ tự, tên, độ dài), mỗi lần tối đa 50, tham số `playlist_from` |
| `download_video` | Thêm `playlist_videos` (các số thứ tự cần tải) |
| `list_video_sites` | `popular` thay `tested` |
| Mô tả tool, lời lỗi, `MCP_INSTRUCTIONS` | Bỏ tên công cụ bên trong, dặn AI gọi là công cụ tải video của Tabby |

## Dễ hỏng, phải có test

- Playlist có hai lần cùng một video; playlist đổi giữa lúc xem và tải; bỏ tick hết thì không tải được.
- Danh sách hàng nghìn dòng: cuộn, sắp xếp, tiến độ không gửi lại cả danh sách.
- Thay đổi tới trước khi nạp xong danh sách không bị mất.
- Cửa sổ 900×600 vẫn dùng được cả hai cột.
- Phím Delete không hủy nhầm lượt đang tải.

## Xong khi

Kiểm tra chuẩn và e2e xanh, chủ dự án xem ảnh app thật trước khi phát hành.

## Bổ sung: nút lọc ở hai danh sách tải

Chủ dự án yêu cầu 2027-01-02. Nút lọc cạnh ô tìm của cả hai bảng, theo mẫu bảng lọc chung (`FilterPanel`, `FilterChip`): trạng thái, loại, trang, tài khoản (chỉ hộp Tải về), ngày tải. Chỉ hiện giá trị đang có; nhóm trên 8 giá trị có ô tìm. Đang tìm hoặc lọc thì “Bỏ các mục đã xong” chỉ bỏ mục đang hiện. MCP không đổi: đây là cách xem trên màn hình, AI đã thấy đủ các trường để tự lọc.
