import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType, McpStatus } from '../../../shared/types'
import { MASKED_TOKEN, mcpSnippets } from '../mcp-snippets'
import { accountDisplayName } from '../../../shared/account-name'
import { MAX_AI_NOTES } from '../../../shared/validation'

export interface McpSettingsProps {
  status: McpStatus
  types: AccountType[]
  accounts: Account[]
  onSetEnabled: (enabled: boolean) => void
  /** Chỉ gọi với số nguyên 1024–65535. */
  onSetPort: (port: number) => void
  onRegenerateToken: () => void
  onSetTypeMcp: (typeId: number, enabled: boolean) => void
  onSetTypePageControl: (typeId: number, enabled: boolean) => void
  /** Lưu khi rời ô và chữ đã đổi. */
  onSetTypeAiNotes: (typeId: number, notes: string) => void
  onSetAccountMcp: (accountId: number, enabled: boolean) => void
  onCopy: (text: string) => void
}

function parsePort(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const port = Number(trimmed)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null
  return port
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

export function McpSettings(props: McpSettingsProps) {
  const {
    status,
    types,
    accounts,
    onSetEnabled,
    onSetPort,
    onRegenerateToken,
    onSetTypeMcp,
    onSetTypePageControl,
    onSetTypeAiNotes,
    onSetAccountMcp,
    onCopy,
  } = props
  const { t } = useTranslation()
  const [portText, setPortText] = useState(String(status.port))
  const [showToken, setShowToken] = useState(false)

  const parsedPort = parsePort(portText)
  const portIsValid =
    parsedPort !== null && parsedPort >= 1024 && parsedPort <= 65535 && parsedPort !== status.port
  const shownToken = showToken ? status.token : MASKED_TOKEN
  const shownSnippets = mcpSnippets(status.url, shownToken, status.bridge)
  const realSnippets = mcpSnippets(status.url, status.token, status.bridge)

  const stateText = status.running
    ? t('mcp.running', { url: status.url })
    : status.enabled
      ? t('mcp.error', { error: status.error ?? '' })
      : t('mcp.stopped')

  const blocks = [
    {
      key: 'claudeCode',
      label: t('mcp.claudeCode'),
      shown: shownSnippets.claudeCode,
      real: realSnippets.claudeCode,
    },
    {
      key: 'claudeDesktop',
      label: t('mcp.claudeDesktop'),
      shown: shownSnippets.claudeDesktop,
      real: realSnippets.claudeDesktop,
    },
  ]

  return (
    <section className="mcp-settings" aria-labelledby="mcp-settings-title">
      <h2 id="mcp-settings-title">{t('mcp.title')}</h2>

      <label>
        <input
          type="checkbox"
          checked={status.enabled}
          onChange={(event) => onSetEnabled(event.target.checked)}
        />
        <span>{t('mcp.enable')}</span>
      </label>
      <p className="mcp-state">{stateText}</p>

      <div>
        <label>
          <span>{t('mcp.port')}</span>
          <input
            type="number"
            min={1024}
            max={65535}
            value={portText}
            onChange={(event) => setPortText(event.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!portIsValid}
          onClick={() => {
            if (parsedPort !== null) onSetPort(parsedPort)
          }}
        >
          {t('mcp.savePort')}
        </button>
      </div>

      <div>
        <span>{t('mcp.token')}</span>
        <code className="mcp-token">{shownToken}</code>
        <button type="button" onClick={() => setShowToken((value) => !value)}>
          {showToken ? t('mcp.hideToken') : t('mcp.showToken')}
        </button>
        <button type="button" onClick={onRegenerateToken}>
          {t('mcp.regenerate')}
        </button>
      </div>

      <h3>{t('mcp.connect')}</h3>
      {blocks.map((block) => (
        <div key={block.key}>
          <p>{block.label}</p>
          <pre className="mcp-snippet">{block.shown}</pre>
          <button
            type="button"
            aria-label={`${t('mcp.copy')}: ${block.label}`}
            onClick={() => onCopy(block.real)}
          >
            {t('mcp.copy')}
          </button>
        </div>
      ))}

      <h3>{t('mcp.scope')}</h3>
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
