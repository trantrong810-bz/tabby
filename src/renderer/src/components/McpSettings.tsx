import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { McpStatus } from '../../../shared/types'
import { MASKED_TOKEN, MCP_AGENTS, mcpSnippets, type McpAgent } from '../mcp-snippets'
import { CodeBlock } from './CodeBlock'
import { useFocusInvalid } from '../hooks/useFocusInvalid'
import { useSettingsDirty } from './SettingsDirty'
import { SettingsFooter } from './SettingsFooter'
import { Tabs } from './Tabs'
import { ChevronRightIcon } from './icons'

export interface McpSettingsProps {
  status: McpStatus
  onSetEnabled: (enabled: boolean) => void
  /** Chỉ gọi với số nguyên 1024–65535. */
  onSetPort: (port: number) => void
  onRegenerateToken: () => void
  onCopy: (text: string) => Promise<void> | void
}

function parsePort(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const port = Number(trimmed)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null
  return port
}

/**
 * Tab "Cài đặt MCP cho Claude và AI agent": bật server, cổng, lệnh kết nối; mã truy cập gập trong mục
 * "Nâng cao". Ô "Bật MCP server" và ô Cổng lưu cùng lúc bằng một nút Lưu ở chân hộp Cài đặt (rà soát
 * UI 2026-12-21, mục 11B); các nút khác (chép, hiện mã, tạo mã mới) làm ngay.
 */
export function McpSettings({
  status,
  onSetEnabled,
  onSetPort,
  onRegenerateToken,
  onCopy,
}: McpSettingsProps) {
  const { t } = useTranslation()
  const [portText, setPortText] = useState(String(status.port))
  const [enabled, setEnabled] = useState(status.enabled)
  const [portError, setPortError] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [agent, setAgent] = useState<McpAgent>('claudeCode')

  const formRef = useRef<HTMLFormElement>(null)
  const armFocusInvalid = useFocusInvalid(formRef)
  useSettingsDirty(enabled !== status.enabled || portText.trim() !== String(status.port))

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const port = parsePort(portText)
    if (port === null) {
      setPortError(true)
      armFocusInvalid()
      return
    }
    setPortError(false)
    if (enabled !== status.enabled) onSetEnabled(enabled)
    if (port !== status.port) onSetPort(port)
  }
  const snippets = mcpSnippets(status.bridge)
  const agentLabel = (a: McpAgent): string => t(`mcp.agents.${a}`)

  const stateText = status.running
    ? t('mcp.running', { url: status.url })
    : status.enabled
      ? t('mcp.error', { error: status.error ?? '' })
      : t('mcp.stopped')

  return (
    <section className="mcp-settings">
      <form
        ref={formRef}
        id="mcp-settings-form"
        className="mcp-settings-form"
        noValidate
        onSubmit={save}
      >
        <label>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          <span>{t('mcp.enable')}</span>
        </label>
        <p className="mcp-state">{stateText}</p>

        <div className="field mcp-port">
          <label className="field-label" htmlFor="mcp-port">
            {t('mcp.port')}
          </label>
          <input
            id="mcp-port"
            className="input"
            type="number"
            min={1024}
            max={65535}
            value={portText}
            aria-invalid={portError || undefined}
            aria-describedby={portError ? 'mcp-port-error' : undefined}
            onChange={(event) => setPortText(event.target.value)}
          />
          {portError && (
            <p id="mcp-port-error" className="field-error" role="alert">
              {t('mcp.portInvalid')}
            </p>
          )}
        </div>
      </form>
      <SettingsFooter>
        <button type="submit" form="mcp-settings-form" className="btn btn-primary">
          {t('common.save')}
        </button>
      </SettingsFooter>

      <h3>{t('mcp.connect')}</h3>
      <Tabs
        label={t('mcp.connect')}
        idPrefix="mcp-agent"
        variant="segmented"
        items={MCP_AGENTS.map((id) => ({ id, label: agentLabel(id) }))}
        value={agent}
        onChange={setAgent}
      />
      <div
        role="tabpanel"
        id={`mcp-agent-panel-${agent}`}
        aria-labelledby={`mcp-agent-tab-${agent}`}
        className="mcp-agent-panel"
      >
        <p className="field-hint">{t(`mcp.agentHints.${agent}`)}</p>
        <CodeBlock key={agent} label={agentLabel(agent)} code={snippets[agent]} onCopy={onCopy} />
      </div>
      <p className="mcp-note">{t('mcp.webNote')}</p>
      <details className="mcp-advanced">
        <summary className="disclosure">
          <ChevronRightIcon />
          {t('mcp.advanced')}
        </summary>
        <p className="field-hint">{t('mcp.tokenHint')}</p>
        <div className="mcp-token-row">
          <CodeBlock
            label={t('mcp.token')}
            code={showToken ? status.token : MASKED_TOKEN}
            copyText={status.token}
            onCopy={onCopy}
          />
          <div className="mcp-token-actions">
            <button type="button" className="btn" onClick={() => setShowToken((value) => !value)}>
              {showToken ? t('mcp.hideToken') : t('mcp.showToken')}
            </button>
            <button type="button" className="btn" onClick={onRegenerateToken}>
              {t('mcp.regenerate')}
            </button>
          </div>
        </div>
      </details>
    </section>
  )
}
