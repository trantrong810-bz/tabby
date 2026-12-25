import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType } from '../../../shared/types'
import { MAX_AI_NOTES } from '../../../shared/validation'
import { TypeIcon } from './TypeIcon'

export interface McpScopeProps {
  types: AccountType[]
  onSetTypeMcp: (typeId: number, enabled: boolean) => void
  onSetTypePageControl: (typeId: number, enabled: boolean) => void
  /** Lưu khi rời ô và chữ đã đổi. */
  onSetTypeAiNotes: (typeId: number, notes: string) => void
}

/** Ô "Ghi chú cho AI" của một loại: giữ chữ đang gõ, lưu khi rời ô nếu đã đổi. */
function AiNotesField({ type, onSave }: { type: AccountType; onSave: (notes: string) => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(type.aiNotes)
  const id = `mcp-ai-notes-${type.id}`
  return (
    <div className="field mcp-ai-notes">
      <label className="field-label" htmlFor={id}>
        {t('mcp.aiNotes')}
      </label>
      <textarea
        id={id}
        className="input"
        rows={3}
        maxLength={MAX_AI_NOTES}
        spellCheck={false}
        autoComplete="off"
        autoFocus
        aria-label={`${t('mcp.aiNotes')}: ${type.name}`}
        aria-describedby={`${id}-hint`}
        placeholder={t('mcp.aiNotesPlaceholder')}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          if (text.trim() !== type.aiNotes) onSave(text)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
          if (text === type.aiNotes) return
          event.preventDefault()
          event.stopPropagation()
          setText(type.aiNotes)
        }}
      />
      <p id={`${id}-hint`} className="field-hint">
        {t('mcp.aiNotesHint')}
      </p>
    </div>
  )
}

/** Tab "Tài khoản agent được thấy": bảng bật MCP, thao tác trên trang, ghi chú theo loại (từng tài khoản: cột ở Quản lý tài khoản). */
export function McpScope({
  types,
  onSetTypeMcp,
  onSetTypePageControl,
  onSetTypeAiNotes,
}: McpScopeProps) {
  const { t } = useTranslation()
  const [openId, setOpenId] = useState<number | null>(null)

  return (
    <section className="mcp-settings">
      <p>{t('mcp.scopeHint')}</p>
      {types.length === 0 ? (
        <p>{t('mcp.noTypes')}</p>
      ) : (
        <>
          <table className="mcp-scope" aria-label={t('mcp.scope')}>
            <thead>
              <tr>
                <th scope="col" className="num">
                  {t('mcp.colNo')}
                </th>
                <th scope="col">{t('mcp.colType')}</th>
                <th scope="col" className="col-check">
                  {t('mcp.colVisible')}
                </th>
                <th scope="col" className="col-check">
                  {t('mcp.colPage')}
                </th>
                <th scope="col">{t('mcp.aiNotes')}</th>
              </tr>
            </thead>
            <tbody>
              {types.map((type, index) => {
                const open = type.mcpEnabled && openId === type.id
                const firstLine = (type.aiNotes.split('\n')[0] ?? '').trim()
                return (
                  <Fragment key={type.id}>
                    <tr>
                      <td className="num">{index + 1}</td>
                      <td>
                        <span className="table-type">
                          <TypeIcon type={type} />
                          <span>{type.name}</span>
                        </span>
                      </td>
                      <td className="col-check">
                        <input
                          type="checkbox"
                          className="table-check"
                          aria-label={`${t('mcp.colVisible')}: ${type.name}`}
                          checked={type.mcpEnabled}
                          onChange={(event) => {
                            const enabled = event.target.checked
                            onSetTypeMcp(type.id, enabled)
                            if (!enabled && openId === type.id) setOpenId(null)
                          }}
                        />
                      </td>
                      <td className="col-check">
                        <input
                          type="checkbox"
                          className="table-check"
                          aria-label={`${t('mcp.colPage')}: ${type.name}`}
                          checked={type.mcpPageControl}
                          disabled={!type.mcpEnabled}
                          onChange={(event) => onSetTypePageControl(type.id, event.target.checked)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="link-button mcp-scope-notes"
                          aria-label={`${t('mcp.aiNotes')}: ${type.name}`}
                          aria-expanded={open}
                          title={type.aiNotes || undefined}
                          disabled={!type.mcpEnabled}
                          onClick={() =>
                            setOpenId((current) => (current === type.id ? null : type.id))
                          }
                        >
                          {firstLine || t('mcp.aiNotesAdd')}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="mcp-notes-row">
                        <td colSpan={5}>
                          <AiNotesField
                            key={type.id}
                            type={type}
                            onSave={(notes) => onSetTypeAiNotes(type.id, notes)}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          <p className="mcp-page-control-hint">{t('mcp.pageControlHint')}</p>
        </>
      )}

      <p className="mcp-note">{t('mcp.note')}</p>
    </section>
  )
}
