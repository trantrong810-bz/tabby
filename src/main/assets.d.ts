// Kiểu cho `import x from '…?asset'` của electron-vite.
/// <reference types="electron-vite/node" />

/** Nội dung file dạng chữ (`import x from '…?raw'`). */
declare module '*?raw' {
  const content: string
  export default content
}
