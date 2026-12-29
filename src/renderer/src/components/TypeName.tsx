import { createContext, useContext } from 'react'
import type { AccountType } from '../../../shared/types'
import type { SentencePart } from '../activity-text'
import { TypeIcon } from './TypeIcon'

/** Các loại đang có, để chỗ chỉ biết tên loại (thông báo, Thùng rác) vẽ được icon. App cung cấp. */
export const TypesContext = createContext<readonly AccountType[]>([])

/** Tên loại với icon đứng ngay trước; loại không còn thì dùng icon chữ cái. Task 5. */
export function TypeName({ name }: { name: string }) {
  const types = useContext(TypesContext)
  const type = types.find((candidate) => candidate.name === name)
  return (
    <span className="type-text">
      <TypeIcon type={type ?? { name, icon: null, autoIcon: null }} />
      {name}
    </span>
  )
}

/** Câu của thông báo: đoạn đậm, tên loại có icon. Task 5. */
export function Sentence({ parts }: { parts: readonly SentencePart[] }) {
  return (
    <>
      {parts.map((part, index) => {
        const content = part.type ? <TypeName name={part.text} /> : part.text
        return part.bold ? (
          <strong key={index}>{content}</strong>
        ) : (
          <span key={index}>{content}</span>
        )
      })}
    </>
  )
}
