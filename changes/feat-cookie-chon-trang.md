---
bump: minor
---

## User

- Hộp Cookie: ô gõ tên miền thay bằng danh sách chọn nổi đè lên bảng; mỗi dòng là một trang đang mở của tài khoản (tên trang, tên miền, số cookie), chọn được nhiều trang
- Trên cùng danh sách có "Tất cả cookie" và "Tất cả trang đang mở"; mặc định chọn trang đang xem
- Xuất cookie theo đúng các trang đang chọn

## Developer

- filterCookiesBySites / siteOfPageUrl / validateCookieSites in shared/cookies.ts; cookies:exportText|exportFile take `sites: string[] | null` (null = all cookies, max 50 domains)
