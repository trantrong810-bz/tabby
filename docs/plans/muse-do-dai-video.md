# Cột "Video hôm nay" và Hạn mức "đã dùng"

Chủ dự án yêu cầu và duyệt mẫu 2026-12-26 ("Ok. làm đi"). Một PR, ảnh app thật gửi duyệt **trước khi phát hành**.

## Bản chốt

- Quản lý tài khoản: cột "Video" đổi tên thành **"Video hôm nay"**.
- Dòng đầu của ô: **`X / Y:YY`**. X = số video hôm nay (như cũ), Y:YY = tổng độ dài (phút:giây, từ một giờ là `h:mm:ss`). Chưa có video: `0 / 0:00`.
- Có video chưa đọc được độ dài: tổng có dấu `+` (`2 / 0:12+`) và dòng nhỏ "1 video chưa rõ độ dài". Chưa rõ video nào: `2 / ?`.
- Rê chuột (hoặc focus) vào ô tiêu đề: hiện "Số video hôm nay / Tổng độ dài các video".

- Cột Hạn mức (chủ dự án chốt 2026-12-26: "Chỉ cần ghi ở dạng: 1.9B tokens left. trỏ vào thì ghi cụ thể dạng: 2% used (1.9B tokens left)"): dòng Tuần ghi "đã dùng 85%"; dòng Bổ sung ghi "còn 1,9 tỷ token", trỏ vào hiện "Đã dùng 2% (còn 1,9 tỷ token)". Thanh màu của cả hai dài theo phần đã dùng.

## Cách đọc

Trang Muse ghi `Video duration: 0:03` trong mỗi tin có video, chỉ khi tin đã dựng đủ (cuộn tới). `muse-reader.ts` lấy các độ dài này, đủ độ dài của mọi video trong tin mới tính (`seconds`), không đoán. Độ dài hiện chậm thì chờ khoảng 3 giây. Video đã biết từ lần đọc trước mà chưa có độ dài thì lần sau cuộn tới đọc lại.

Lưu ở cột `muse_messages.seconds` (thêm qua `REQUIRED_COLUMNS`), NULL = chưa biết. Không lưu chữ của tin.

## Trang Muse tiếng Việt (thêm 2026-12-26)

Tài khoản #34 báo "Không đọc được khung chat" vì trang hiện tiếng Việt, Tabby chỉ tìm chữ tiếng Anh. `muse-reader.ts` nhận cả hai: nút "Cài đặt"; "Mở đoạn chat và các đoạn chat phụ"; "Bạn:"; tin thu gọn "Tin nhắn của người dùng:", "Tin nhắn của Assistant:"; "Thời lượng video: 0:03"; mốc giờ ngày khác có giờ đứng trước ("17:31 25 thg 12").

Hạn mức: hộp "Cài đặt", nút menu "Cài đặt Ctrl+,"; hai thanh "Gói miễn phí / Giới hạn hàng tuần sẽ đặt lại vào 28 tháng 12 / Đã dùng 0%" và "Token bổ sung / Không bao giờ hết hạn / Đã dùng 0% (còn 2 tỷ token)". Nút mở video là phần tử `role=button`, tên "Mở video có hoạt ảnh …"; nút tạo chat phụ "Đoạn chat phụ mới". Chưa thấy trên trang thật: cách viết số token lẻ (nhận cả `1,9 tỷ` và `1.9 tỷ`), mốc giờ hôm nay (nhận dạng `17:31`).

## Ảnh hưởng MCP

`get_muse_usage`, `refresh_muse_usage`: thêm `video_seconds_today` (giây) và `videos_without_length` (chỉ có khi lớn hơn 0). Sửa mô tả tool, `MCP_INSTRUCTIONS`, `docs/huong-dan-muse-ai.md`. Không thêm tool (vẫn cùng số tool). `week_left_percent`, `additional_*_left` giữ nguyên: AI dùng số còn lại để chọn tài khoản, đổi cách hiện trên bảng không đổi dữ liệu.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, kiểu ở `src/shared`, cột trong `db.ts`, `muse-reader.ts`, MCP, i18n, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: cộng và lưu độ dài. Task 2: ô Video hôm nay. Task 3: chú thích ở ô tiêu đề. Task 4: ô Hạn mức. Task 5: hiểu chữ hạn mức tiếng Việt |

## Task 1: Cộng và lưu độ dài

Sửa `src/main/muse-chats.ts`, `src/main/muse-store.ts`. Đọc `src/main/db.ts`, `src/shared/types.ts`. Test: `muse-chats.test.ts`, `muse-store.test.ts`.

- `MuseMessage` thêm trường tùy chọn `seconds?: number`: tổng độ dài (giây) các video trong tin; không có = chưa biết. Sửa chú thích của kiểu.
- `ChatCount` thêm `seconds: number` (cộng `seconds` của tin video đã biết) và `withoutLength: number` (cộng `videos` của tin video không có `seconds`). `countChat` tính thêm hai số này, phần đếm khác giữ nguyên.
- `MuseStore.usage` trả thêm `videoSecondsToday`, `videosWithoutLength` (cộng qua mọi chat).
- Bảng `muse_messages` đã có cột `seconds INTEGER` (NULL = chưa biết): `saveChats` ghi, `chats` đọc. Khi NULL thì tin trả về **không có** khóa `seconds` (dự án bật `exactOptionalPropertyTypes`).
- Không sửa gì khác, giữ nguyên các chú thích đang có.

## Task 2: Ô "Video hôm nay"

Sửa `src/renderer/src/muse-format.ts`, `src/renderer/src/components/MuseCells.tsx`. Đọc `src/shared/types.ts`. Test: `muse-format.test.ts`, `MuseCells.test.tsx`.

- `muse-format.ts` xuất `videoLength(usage: MuseUsage): string`: `videoSecondsToday` thành `m:ss` (`0:06`, `12:05`), từ 3600 giây là `h:mm:ss` (`1:02:05`). `videosWithoutLength > 0` thì thêm `+` ở cuối; mọi video đều chưa rõ độ dài (`videosWithoutLength >= videosToday`, và lớn hơn 0) thì trả `?`.
- `MuseVideosCell`: `<strong>` ghi `{videosToday} / {videoLength(usage)}` thay cho `muse.videosToday` (khóa này đã bỏ). Khi `videosWithoutLength > 0`, ngay dưới là `<span className="muse-note">` với `t('muse.lengthMissing', { count: usage.videosWithoutLength })`, rồi tới dòng giờ cập nhật như cũ.
- Sửa chú thích của component cho khớp. Không sửa gì khác.

## Task 3: Chú thích khi rê vào ô tiêu đề

Tạo `src/renderer/src/components/ColumnTip.tsx`, sửa `src/renderer/src/components/AccountsTable.tsx`. Đọc `src/renderer/src/components/InfoTip.tsx`, `src/renderer/src/floating.ts`. Test: `AccountsTable.test.tsx`.

- `ColumnTip({ id, text, onClose })`: `<span ref id role="tooltip" className="info-tip-bubble">{text}</span>`, dùng `useFloating(ref, true)` (neo vào ô tiêu đề là phần tử cha), và nghe phím Esc như `InfoTip` (pha capture, `stopPropagation`, gọi `onClose`).
- `AccountsTable`: chỉ cột `museVideos` có chú thích `t('muse.videosHead')`. Hiện khi rê chuột vào cả ô `<th>` hoặc khi nút bên trong được focus; ẩn khi rời chuột, mất focus, hoặc Esc. `ColumnTip` là con trực tiếp của `<th>`. Nút `.table-sort` có `aria-describedby` = id của chú thích khi đang hiện (dùng `useId`). Bấm tiêu đề vẫn sắp xếp như cũ, kéo đổi độ rộng vẫn như cũ.
- Không cần CSS mới. Không sửa gì khác.

## Task 4: Ô Hạn mức ghi phần đã dùng

Sửa `src/renderer/src/components/MuseCells.tsx`, chỉ hàm `percentText` và `MuseQuotaCell`. Đọc `muse-format.ts`, `ColumnTip.tsx`. Test: `MuseCells.test.tsx`.

- Khóa i18n mới: `muse.used` ("đã dùng {{value}}"), `muse.tokensLeft` ("còn {{value}} token"), `muse.extraDetail` ("Đã dùng {{used}} (còn {{left}} token)"). `muse.left` và `muse.out` đã bỏ.
- `percentText(used)`: phần trăm đã dùng; 0 < used < 1 thì `<1%`; used < 100 thì làm tròn nhưng không quá `99%`; từ 100 là `100%`.
- Dòng Tuần: `t('muse.used', { value: percentText(weekUsed) })`, chưa rõ thì `muse.unknown` như cũ. Thanh: `width` và `aria-valuenow` là phần trăm đã dùng làm tròn (0 khi chưa rõ). Màu (`week-low`, `used-up`) giữ như cũ.
- Dòng Bổ sung: có `extraLeft` thì `t('muse.tokensLeft', { value: formatTokens(...) })` (0 thì "còn 0 token"); chỉ có `extraUsed` thì `muse.used`; không có cả hai thì `muse.noExtra`. Thanh theo `extraUsed`; `extraUsed` null thì 0, riêng khi đã hết (`extraOut`) thì 100. Màu như cũ.
- Khi biết cả `extraUsed` và `extraLeft`: câu `muse.extraDetail` là `aria-valuetext` của thanh Bổ sung, và hiện bằng `ColumnTip` khi rê chuột vào phần Bổ sung.
- Dòng chữ và thanh của Bổ sung nằm chung trong `<div className="muse-extra">` (đã có CSS), nhận `onMouseEnter` / `onMouseLeave`; `ColumnTip` là con trực tiếp của nó, `id` từ `useId`. Hook phải đặt trước mọi `return`.

## Task 5: Hiểu chữ hạn mức tiếng Việt

Sửa `src/main/muse-parse.ts`. Đọc `muse-parse.test.ts`. Test: `muse-parse.test.ts`.

- Mọi hàm chuẩn hóa chữ bằng `normalize('NFC')` trước khi so. Tiếng Anh giữ nguyên hành vi.
- `parseTokens`: nhận thêm đơn vị `nghìn`, `triệu`, `tỷ` / `tỉ` trước chữ `token` ("còn 1,9 tỷ token"). Có đơn vị tiếng Việt thì dấu `,` hoặc `.` là dấu thập phân; không có đơn vị thì dấu `.` hoặc `,` đứng trước đúng 3 chữ số là dấu ngăn nghìn ("1.234 token" là 1234).
- `parseResetDate`: mốc "đặt lại" như "resets"; ngày dạng `28 tháng 12`, `28 thg 12`, có thể kèm năm (`, 2027`); "hôm nay", "ngày mai". Suy ra năm bằng đúng cách đang dùng cho tiếng Anh.
- `barPercent`: nhận thêm "Đã dùng 36%" (số đứng sau chữ).
- `parseQuota`: thanh tuần có "hàng tuần", thanh bổ sung có "bổ sung" (trong tên hoặc chữ).
- `\\b` không hiểu chữ có dấu: với chữ tiếng Việt dùng `(?<![\\p{L}\\p{N}])` và cờ `u`.
