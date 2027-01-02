---
bump: minor
---

## User

- Thêm nút Tiện ích ở cột trái; tiện ích đầu tiên là Tải video
- Dán link YouTube, Facebook, TikTok, Instagram và nhiều trang khác để tải video về máy, chọn chất lượng từ 480p đến 4K, chỉ lấy âm thanh MP3, hoặc kèm phụ đề tiếng Việt, tiếng Anh
- Link nằm trong playlist: chọn tải một video hoặc cả playlist, có ghi rõ số video
- Nhờ Claude hoặc AI agent tải video giúp bạn bằng cách gửi link khi chat
- Chuông và thông báo Windows báo khi video hoặc tiện ích tải xong hay bị lỗi
- Lần đầu mở Tải video, app tải thêm khoảng 163 MB công cụ, chỉ một lần
- YouTube đôi khi đòi xác minh không phải robot, lúc đó bấm Thử lại; video có khóa bản quyền hoặc cần đăng nhập thì chưa tải được

## Developer

- Add utilities panel (`utilities.tsx`, `UtilityMenu`, `UtilitiesScreen`) and a `utilities` screen kind
- Add video downloader on yt-dlp nightly: `videos.ts` queue, `video-kit.ts` (yt-dlp, Deno, ffmpeg with SHA-256 check), `video-run.ts` (process tree kill), migration 25 `videos`
- Add six MCP tools (73 total): `get_video_info`, `download_video`, `list_videos`, `wait_for_video`, `control_video`, `install_video_tools`
- Add `video` and `utility` kinds to the activity log, with `done` and `failed` actions
- Route yt-dlp through `video-guard.ts`, a local proxy that refuses private addresses on every hop
- Check every finished file with ffprobe, and move it into Downloads under its real name only then
- Split `DownloadsApi` out of `ipc-contract.ts`; downloads may set `canPause: false`
- Add `tai-video` end-to-end scenario with a fake yt-dlp and tool server
