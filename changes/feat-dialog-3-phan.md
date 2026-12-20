---
bump: minor
---

## User

- Hộp thoại tạo, sửa tài khoản và các hộp thoại khác chia làm 3 phần: tiêu đề và nhóm nút Hủy, Lưu luôn hiện, chỉ phần nội dung ở giữa cuộn khi dài
- Thêm nút X ở góc phải tiêu đề để đóng hộp thoại

## Developer

- Dialog renders a fixed header (title + close button), a scrollable body and a fixed footer; new props footer, onSubmit, noValidate, bodyClassName
- Move AccountForm, AccountTypeForm, BulkEditDialog, ConfirmDialog, UpdateDialog, WhatsNewDialog buttons into the Dialog footer
- Header/footer borders appear only while body content is hidden on that side
