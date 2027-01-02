export const FILE_KINDS = [
  'video',
  'audio',
  'image',
  'document',
  'archive',
  'program',
  'other',
] as const
export type FileKind = (typeof FILE_KINDS)[number]

const EXTENSIONS: Record<Exclude<FileKind, 'other'>, string> = {
  video: 'mp4 mkv webm mov avi m4v wmv flv ts 3gp mpg mpeg',
  audio: 'mp3 m4a wav flac ogg opus aac wma',
  image: 'jpg jpeg png gif webp bmp svg avif heic tif tiff ico psd',
  document:
    'pdf doc docx xls xlsx ppt pptx csv tsv txt md rtf odt ods odp epub json xml html htm srt',
  archive: 'zip rar 7z tar gz bz2 xz tgz iso',
  program: 'exe msi msix bat cmd ps1 vbs js jar apk com scr reg lnk',
}
const KIND_OF = new Map(
  Object.entries(EXTENSIONS).flatMap(([kind, list]) =>
    list.split(' ').map((ext) => [ext, kind as FileKind] as const),
  ),
)

/** Loại file theo đuôi, cho bộ lọc của hộp Tải về. */
export function fileKind(fileName: string): FileKind {
  const dot = fileName.lastIndexOf('.')
  return (dot > 0 && KIND_OF.get(fileName.slice(dot + 1).toLowerCase())) || 'other'
}
