# Cài đặt: sửa là lưu luôn

Chủ dự án, 2026-12-25: "Màn cài đặt, bỏ hết các nút lưu đi. Sửa là lưu luôn". Một PR, bản minor, làm ngay sau 0.61.0.

## Phạm vi

- Bỏ nút Lưu ở mọi mục Cài đặt: Chung, Tab và RAM, Bảo mật, MCP.
- **Ô tick, ô chọn**: đổi là áp ngay.
- **Ô số** (phút ngủ, phút đóng, trần RAM, luân phiên, tự khóa, cổng MCP): lưu khi rời ô hoặc bấm Enter, không lưu từng chữ số (gõ "20" không được lưu thành "2"). Có chữ "Đã lưu" cạnh ô.
- **Giá trị sai không được lưu**: ô đỏ kèm lý do, giá trị cũ vẫn dùng. Ô khác đúng thì vẫn lưu. Phút đóng ≤ phút ngủ thì cả hai ô này giữ giá trị cũ.
- **Esc khi đang ở ô nhập** (chủ dự án: "esc tương đương với trả lại giá trị cũ"): ô đã sửa thì về giá trị đang lưu, không lưu, không đóng hộp; ô chưa sửa thì Esc đóng hộp như thường.
- **Chỉ nút X và Esc đóng được hộp Cài đặt**, bấm ra ngoài không đóng (chủ dự án: "Ấn ra ngoài không được đóng").
- Bấm X khi con trỏ còn trong ô số: lưu trước rồi đóng. Bỏ hộp hỏi "Có thay đổi chưa lưu".
- Đổi, bật, tắt mã PIN vẫn qua hộp thoại nhập PIN như cũ.

## Ảnh hưởng MCP

Không đổi tool nào: chỉ đổi lúc giao diện gọi lưu. `get_tab_settings`, `update_tab_settings` dùng cùng giá trị và giới hạn như trước.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `SettingsScreen.tsx`, `McpScreen.tsx`, xóa `SettingsFooter`, `SettingsDirty`, i18n, CSS, e2e, tài liệu |
| DeepSeek | Task 1: Tab và RAM, Bảo mật. Task 2: Chung, MCP. Task 3: Esc trả lại giá trị cũ |

## Task 1: Tab và RAM, Bảo mật lưu ngay

Sửa `src/renderer/src/components/TabSettings.tsx` và `src/renderer/src/components/SecurityScreen.tsx`. Không còn import `SettingsFooter`, `SettingsDirty`; không còn nút Lưu, trạng thái `saving`. Cập nhật chú thích đầu component (tiếng Việt). Test: `TabSettings.test.tsx`, `SecurityScreen.test.tsx`.

**TabSettings**
- Mỗi ô gọi `commit(id)` khi `onBlur`; form `onSubmit` (Enter trong ô) `preventDefault` rồi `commit` ô đang có con trỏ (`document.activeElement?.id`).
- `commit`: đọc `values` hiện tại. `next` bắt đầu bằng giá trị đang lưu (`stored`, kiểu `TabLifecycleSettings`). Ô nào hợp lệ (số nguyên trong `LIMITS`) thì lấy vào `next`; ô sai vào `badFields`. Rồi nếu phút ngủ và phút đóng đều hợp lệ mà đóng ≤ ngủ thì thêm `closeAfterMinutes` vào `badFields`; phút ngủ hoặc phút đóng có trong `badFields` thì **cả hai** giữ giá trị `stored`.
- `next` khác `stored` thì gọi `window.api.setTabLifecycle(next)`, xong đặt `stored` = kết quả và `savedField` = ô vừa commit; lỗi thì `failed`. Không đụng `values` khi lưu xong (người dùng có thể đang gõ ô khác). Không khác thì không gọi.
- Hai lần lưu gần nhau: dùng `useRef` giữ `stored` mới nhất để lần sau so đúng, cập nhật ngay khi gọi (lưu lỗi thì trả về giá trị cũ).
- "Đã lưu": `<span className="settings-saved" role="status">{t('tabSettings.saved')}</span>`, chỉ có ở ô `savedField`, đặt sau ô nhập và trước gợi ý; mất khi gõ tiếp ở bất kỳ ô nào.
- Không dời con trỏ (bỏ `useFocusInvalid`).

**SecurityScreen**
- Ô "Tự khóa": lưu khi rời ô hoặc Enter (form `onSubmit`), chỉ gọi `window.api.setAutoLockMinutes` khi hợp lệ và khác `status.autoLockMinutes`. Sai thì `security.autoLockInvalid`, không gọi. Enter rồi rời ô không được gọi hai lần cho cùng một giá trị.
- Ô "Cho mở khóa bằng 3 tên": tick là gọi `window.api.setUsernameUnlock(giá trị)` ngay; lỗi thì ô về như cũ và hiện `form.errorGeneric`.
- Xong mỗi lần gọi `onStatus(kết quả)`, hiện "Đã lưu." (`security.autoLockSaved`) như cũ.
- Các nút PIN và `SecurityPinDialog` giữ nguyên.

## Task 2: Chung, MCP lưu ngay

Sửa `src/renderer/src/components/LanguageSwitcher.tsx` và `src/renderer/src/components/McpSettings.tsx`. Không còn import `SettingsFooter`, `SettingsDirty`; không còn nút Lưu. Cập nhật chú thích đầu component (tiếng Việt). Test: `LanguageSwitcher.test.tsx`, `McpSettings.test.tsx`.

**LanguageSwitcher**
- Bỏ `<form>`, thay bằng `<div className="language-switcher">`. Chọn ngôn ngữ là gọi `setLanguage` ngay; giá trị ô chọn là `i18n.language`.
- Ô "Hỏi trước khi đổi tài khoản": tick là `saveSwitchWarning` ngay. Giữ `fieldset.settings-other` và `<AlertToastSetting />`.

**McpSettings**
- Ô "Bật MCP server": `checked={status.enabled}`, đổi là `onSetEnabled` ngay.
- Ô Cổng: lưu khi rời ô hoặc Enter (form `onSubmit`), chỉ gọi `onSetPort` khi hợp lệ và khác `status.port`. Sai thì lỗi `mcp.portInvalid` ở ô, không gọi; gõ tiếp thì lỗi giữ tới lần rời ô sau. Enter rồi rời ô không được gọi hai lần cho cùng một giá trị (`useRef` nhớ cổng vừa gửi). Không dời con trỏ (bỏ `useFocusInvalid`).

## Task 3: Esc trả lại giá trị cũ

Sửa `TabSettings.tsx`, `SecurityScreen.tsx`, `McpSettings.tsx`, `McpScope.tsx` trong `src/renderer/src/components/`. Chỉ thêm phần này, không đổi gì khác. Test: 4 file `.test.tsx` cùng tên.

- `onKeyDown` ở từng ô nhập (4 ô số ở Tab và RAM, "Tự khóa", Cổng, ô "Ghi chú cho AI"): phím `Escape` mà chữ trong ô **khác** giá trị đang lưu thì `event.preventDefault()`, `event.stopPropagation()`, đặt chữ về giá trị đang lưu, bỏ lỗi của ô đó. Chữ không khác thì không làm gì (để hộp Cài đặt tự đóng).
- Giá trị đang lưu: `stored` (TabSettings), `status.autoLockMinutes`, `status.port`, `type.aiNotes`.
- Trả lại xong rồi rời ô thì không gọi lưu. Con trỏ vẫn ở trong ô.
- TabSettings: trả lại phút ngủ hoặc phút đóng thì bỏ lỗi của cả `closeAfterMinutes`.
- Bộ gõ tiếng Việt: bỏ qua khi `event.nativeEvent.isComposing`.

## Kết quả

DeepSeek viết task 1 (68.272 token, 2 lần gọi), 2 (9.830), 3 (25.944). Tổng 104.046 token. Claude sửa hai chỗ: nút gửi form ẩn ở Tab và RAM vẫn hiện thành khung trống (thay bằng bắt phím Enter), và cổng MCP gõ lại sau khi lưu lỗi thì không được gửi lại.

E2E `scripts/e2e/cai-dat-luu-ngay.mjs` trên app thật: 27/27 ở theme Hiện đại và Tối, 1280×860 và 900×600.
