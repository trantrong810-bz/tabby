---
bump: patch
---

## User

- Nhờ AI tải video từ link thì AI được dặn dùng thẳng trình tải video của Tabby, không mở trình duyệt
- AI được dặn đối chiếu phiên bản Tabby trước mỗi việc mới và lấy lại hướng dẫn nếu Tabby đã cập nhật

## Developer

- Point open_blank_browser, navigate_tab and open_page to download_video in their descriptions, which agents reload after an update, unlike the server instructions
- Move the video line to the top of MCP_INSTRUCTIONS and test that it fits the first 2,048 characters
- Return the current instructions from get_app_info and put the version in the server instructions, so agents connected before an update can tell theirs are old
