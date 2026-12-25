---
bump: patch
release: true
---

## User

- Sửa lỗi cột Video và Tác vụ của tài khoản Muse ghi "Không đọc được khung chat" và không hiện số
- Khi thiếu vài chat phụ, hai cột vẫn hiện số đọc được và ghi "Chưa đủ chat phụ"

## Developer

- Find side chat rows by role (`div role=button`), wait for the docked list to load, and treat a list without side chats as complete
- New read error `partial`: the main chat was read but some side chats were not; the count and its time are kept
