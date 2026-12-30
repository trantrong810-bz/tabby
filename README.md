# Tabby

App desktop Windows để quản lý và dùng song song nhiều tài khoản internet (Facebook, muse.ai, Gmail…) trong một app duy nhất. Mỗi tài khoản có phiên đăng nhập riêng, không đè lên nhau.

> Trạng thái: xem mục "Trạng thái hiện tại" ở [CLAUDE.md](CLAUDE.md). Tải file cài ở [Releases](https://github.com/trantrong810-bz/tabby/releases).

## Tài liệu

| File                                                                               | Nội dung                                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [docs/ke-hoach.md](docs/ke-hoach.md)                                               | Kế hoạch đầy đủ: phạm vi, tính năng, công nghệ, RAM, bảo mật, đồng bộ, lộ trình |
| [docs/quyet-dinh.md](docs/quyet-dinh.md)                                           | Các quyết định đã chốt (kèm ngày) và những gì đã bỏ                             |
| [docs/so-do-module.md](docs/so-do-module.md)                                       | Sơ đồ module: code nào nằm đâu, muốn làm gì thì sửa ở đâu                       |
| [docs/lich-su.md](docs/lich-su.md)                                                 | Nhật ký các đợt đã làm                                                          |
| [docs/yeu-cau-goc.md](docs/yeu-cau-goc.md)                                         | Yêu cầu và câu trả lời gốc của chủ dự án                                        |
| [docs/giai-doan-1.md](docs/giai-doan-1.md)                                         | Kế hoạch chi tiết giai đoạn 1                                                   |
| [docs/huong-dan-thu-gd1.md](docs/huong-dan-thu-gd1.md)                             | Các bước chủ dự án tự thử giai đoạn 1, đối chiếu tiêu chí hoàn thành            |
| [docs/ra-soat-gd1.md](docs/ra-soat-gd1.md)                                         | Kết quả rà soát code cuối giai đoạn 1 và rủi ro để lại                          |
| [docs/conventions/release-conventions.md](docs/conventions/release-conventions.md) | Quy ước version, changelog, release note, phát hành                             |
| [docs/chien-luoc-ai.md](docs/chien-luoc-ai.md)                                     | Chia việc Claude / DeepSeek / Superpowers / code-graph                          |
| [docs/quy-dinh-git.md](docs/quy-dinh-git.md)                                       | Quy định nhánh, commit, PR, phiên bản, changelog                                |
| [CHANGELOG.md](CHANGELOG.md)                                                       | Nhật ký thay đổi kỹ thuật cho lập trình viên                                    |
| [RELEASE_NOTES.md](RELEASE_NOTES.md)                                               | Ghi chú phát hành cho người dùng                                                |
| [CLAUDE.md](CLAUDE.md)                                                             | Hướng dẫn cho Claude (hoặc người mới) tiếp tục dự án                            |

## Phát triển

Yêu cầu **Node.js 22**. Cài phụ thuộc rồi chạy app ở chế độ phát triển:

```bash
npm ci
npm run dev
```

Lệnh kiểm tra chuẩn (phải xanh trước mỗi commit):

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

## Tiếp tục làm việc bằng tài khoản Claude khác

1. Mở Claude Code (web, desktop hoặc CLI) và trỏ vào repo `trantrong810-bz/tabby` (hoặc thư mục `D:\dev\tabby` sau khi `git pull`).
2. Claude sẽ tự đọc `CLAUDE.md`; nếu không, bảo: _"Đọc CLAUDE.md và docs/ rồi tiếp tục dự án."_
3. Mọi quyết định mới hãy ghi vào `docs/quyet-dinh.md` và commit, để lần sau dùng tài khoản nào cũng thấy.
