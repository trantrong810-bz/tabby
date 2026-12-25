# Product

<!-- impeccable:product-schema 1 -->

Sự thật về sản phẩm cho các skill giao diện (Impeccable, Frontend Design, UI UX Pro Max). Quyết định chi tiết: `docs/quyet-dinh.md`.

## Platform

web

(App desktop Electron trên Windows 11; giao diện là React + CSS thuần trong `src/renderer/`. Cửa sổ nhỏ nhất 900×600.)

## Users

- Chủ dự án và người làm việc giống họ: một người quản lý nhiều tài khoản web cùng loại (ví dụ 10 tài khoản Facebook của các trang bán hàng, 100 tài khoản muse.ai để tạo ảnh/video).
- Dùng hằng ngày, nhiều giờ liền, trên máy Windows 11 8–16 GB RAM. Ngôn ngữ chính tiếng Việt, có tiếng Anh.
- Việc chính: mở đúng tài khoản thật nhanh, để 20–40 tài khoản chạy cùng lúc để nhận tin nhắn, chuyển qua lại như tab trình duyệt.

## Product Purpose

Mở và dùng song song nhiều tài khoản web, mỗi tài khoản một phiên riêng không lẫn cookie. Thành công là: tìm và mở một tài khoản trong vài giây, không bao giờ nhầm tài khoản, máy không chậm khi có 20–40 tab.

## Positioning

Một danh sách tài khoản có thứ tự (ID số không dùng lại, loại, tên hiển thị) gắn với phiên trình duyệt riêng, có khóa PIN, thùng rác, và MCP server cục bộ cho AI agent. Không phải trình duyệt chống phát hiện.

## Operating Context

- Cửa sổ thường mở toàn màn hình hoặc nửa màn hình cạnh app khác.
- Trang web của tài khoản chiếm phần lớn diện tích; giao diện của Tabby là khung quanh nó.
- Hay dùng bàn phím: tìm tài khoản, chuyển tab, khóa nhanh.

## Capabilities and Constraints

- Mỗi tài khoản là một `WebContentsView` với partition `persist:<id>`; trang web vẽ đè lên vùng nội dung, không thể phủ giao diện React lên trên nó (hộp thoại phải tạm ẩn trang).
- Tên gọi: "tài khoản", "loại tài khoản", "mật khẩu chính" (đúng 6 số), "mã PIN", "thùng rác", "ngủ"/"đang chạy".
- Hiển thị tài khoản: `ID (tên hiển thị) - tên đăng nhập`, phần trống thì bỏ.
- Ngoài phạm vi: giả vân tay trình duyệt, xoay IP, bot lách phát hiện.

## Brand Commitments

- Tên: Tabby. Biểu tượng: đuôi mèo trắng cuộn trong hình tròn xanh navy, chóp đuôi là chấm xanh nhạt (`build/icon.ico`, bản vẽ gốc `docs/design/icon/icon.svg`).
- Giọng chữ: ngắn, rõ, thân thiện, không dùng từ kỹ thuật với người dùng.
- Hướng diện mạo: "Navy" với ba theme Hiện đại, Sáng, Tối (chọn 2026-12-25, `DESIGN.md`), giữ tab dọc và tìm nhanh Ctrl+K của "Than chì" (2026-12-19).

## Evidence on Hand

- Ảnh giao diện cũ: `docs/screenshots/ui-audit/`; rà soát: `docs/ra-soat-ui.md`.
- Không có số liệu người dùng hay lời nhận xét nào khác; không bịa.

## Product Principles

1. Người dùng hoàn thành việc dễ nhất, không thiết kế để gây ấn tượng.
2. Trang web của tài khoản là nhân vật chính; khung Tabby gọn và yên.
3. Không bao giờ để người dùng nhầm tài khoản: tài khoản đang xem luôn rõ.
4. Thao tác nguy hiểm (xóa vĩnh viễn, lộ mật khẩu) luôn có xác nhận và đảo ngược được khi có thể.

## Accessibility & Inclusion

WCAG 2.1 AA: tương phản chữ ≥ 4.5:1, dùng được hoàn toàn bằng bàn phím, viền focus rõ, không dùng màu là tín hiệu duy nhất, chữ tiếng Việt có dấu không bị cắt.
