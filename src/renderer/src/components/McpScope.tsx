import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { MAX_AI_NOTES } from '../../../shared/validation'

export interface McpScopeProps {
  types: AccountType[]
  accounts: Account[]
  onSetTypeMcp: (typeId: number, enabled: boolean) => void
  onSetTypePageControl: (typeId: number, enabled: boolean) => void
  /** Lưu khi rời ô và chữ đã đổi. */
  onSetTypeAiNotes: (typeId: number, notes: string) => void
  onSetAccountMcp: (accountId: number, enabled: boolean) => void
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
        aria-label={`${t('mcp.aiNotes')}: ${type.name}`}
        aria-describedby={`${id}-hint`}
        placeholder={t('mcp.aiNotesPlaceholder')}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          if (text.trim() !== type.aiNotes) onSave(text)
        }}
      />
      <p id={`${id}-hint`} className="field-hint">
        {t('mcp.aiNotesHint')}
      </p>
    </div>
  )
}

/** Tab "Tài khoản agent được thấy": bật MCP theo loại/tài khoản, thao tác trên trang, ghi chú cho AI. */
export function McpScope({
  types,
  accounts,
  onSetTypeMcp,
  onSetTypePageControl,
  onSetTypeAiNotes,
  onSetAccountMcp,
}: McpScopeProps) {
  const { t } = useTranslation()
  return (
    <section className="mcp-settings">
      <p>{t('mcp.scopeHint')}</p>
      {types.length === 0 ? (
        <p>{t('mcp.noTypes')}</p>
      ) : (
        <div className="mcp-scope">
          {types.map((type) => (
            <div key={type.id}>
              <label>
                <input
                  type="checkbox"
                  checked={type.mcpEnabled}
                  onChange={(event) => onSetTypeMcp(type.id, event.target.checked)}
                />
                <span>{type.name}</span>
              </label>
              <label className="mcp-page-control">
                <input
                  type="checkbox"
                  aria-label={`${t('mcp.pageControl')}: ${type.name}`}
                  aria-describedby={`mcp-page-control-hint-${type.id}`}
                  checked={type.mcpPageControl}
                  disabled={!type.mcpEnabled}
                  onChange={(event) => onSetTypePageControl(type.id, event.target.checked)}
                />
                <span>{t('mcp.pageControl')}</span>
              </label>
              <p id={`mcp-page-control-hint-${type.id}`} className="mcp-page-control-hint">
                {t('mcp.pageControlHint')}
              </p>
              {type.mcpEnabled && (
                <AiNotesField
                  key={`${type.id}:${type.aiNotes}`}
                  type={type}
                  onSave={(notes) => onSetTypeAiNotes(type.id, notes)}
                />
              )}
              <div>
                {accounts
                  .filter((account) => account.typeId === type.id)
                  .map((account) => (
                    <label key={account.id}>
                      <input
                        type="checkbox"
                        checked={account.mcpEnabled}
                        disabled={!type.mcpEnabled}
                        onChange={(event) => onSetAccountMcp(account.id, event.target.checked)}
                      />
                      <span>{accountDisplayName(account)}</span>
                    </label>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mcp-note">{t('mcp.note')}</p>
    </section>
  )
}
