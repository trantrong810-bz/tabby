---
bump: minor
---

## User

- Cài đặt không còn nút Lưu: bật tắt hay chọn là áp dụng ngay, ô nhập số thì lưu khi bấm Enter hoặc rời khỏi ô
- Đang sửa một ô trong Cài đặt mà đổi ý thì bấm Esc để trả lại giá trị cũ
- Bấm ra ngoài không còn làm đóng Cài đặt, chỉ nút X và phím Esc đóng được

## Developer

- Remove `SettingsFooter` and `SettingsDirty` with the unsaved-changes dialog; settings fields commit on blur or Enter and keep the stored value when invalid
- Settings dialog no longer closes on a backdrop click
- MCP: no tool changes, `get_tab_settings` and `update_tab_settings` use the same values and limits
- E2E `scripts/e2e/cai-dat-luu-ngay.mjs`
