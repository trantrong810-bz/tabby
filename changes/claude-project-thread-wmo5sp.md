---
bump: minor
---

## User

- Claude và AI agent giờ làm được ngay trên trang của tài khoản: gõ chữ, bấm nút, nhấn phím, cuộn, tải file lên, chờ trang xong và chờ file tải về
- Dùng được cho muse.ai: nhờ Claude tạo ảnh hoặc video theo prompt rồi tải về, file nằm sẵn trong thư mục Downloads\Tabby
- Thêm ô "Cho AI thao tác trên trang" cho từng loại tài khoản trong Cài đặt › MCP cho AI, mặc định tắt
- AI chỉ tải lên được file trong thư mục Downloads\Tabby và không bao giờ đọc được mật khẩu gõ trên trang
- Danh sách tài khoản trong Cài đặt › MCP cho AI thụt vào dưới loại cho dễ nhìn

## Developer

- Add page control over CDP per tab (`src/main/page-control.ts`): elements snapshot in isolated world 1002, trusted `Input.*` click/type/key/wheel, `DOM.setFileInputFiles` upload limited to the downloads dir via realpath
- Add `src/main/debugger-lease.ts` (ref-counted `webContents.debugger`); `google-signin.ts` now uses it
- MCP: 9 new tools (`get_page_elements`, `click_element`, `type_text`, `press_key`, `scroll_page`, `wait_for_text`, `upload_file`, `list_downloads`, `wait_for_download`); page tools need the new type switch
- DB migration 10: `account_types.mcp_page_control` (default 0); IPC `accountTypes:setPageControl`, `Repository.setAccountTypePageControl`
- e2e `scripts/e2e/muse-dot-1-page-control.mjs` (22 checks, hidden and zoomed tabs) and screenshots `docs/screenshots/muse-dot-1/`; guide `docs/huong-dan-muse-ai.md`; plan `docs/plans/muse-dot-1.md`
- Later: "AI is acting" marker on the tab, iframes, drag and drop (`docs/to-do.md`)
