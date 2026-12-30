// Kênh IPC: MCP server, phạm vi AI được thấy, dấu hiệu AI và nút Dừng AI. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  validateAiNotes,
  validateAuditLimit,
  validateBoolean,
  validateBrowserId,
  validateBrowserIds,
  validateId,
  validateOffset,
  validateOverlayPart,
  validateOverlaySize,
  validatePort,
} from '../../shared/validation'
import type { Handle, IpcDeps } from './types'

export function registerAi(handle: Handle, { repo, mcp, ai }: IpcDeps): void {
  handle(IPC.aiState, () => ai.state())
  handle(IPC.aiStop, (ids) => ai.stop(validateBrowserIds(ids)))
  handle(IPC.aiResume, (ids) => ai.resume(validateBrowserIds(ids)))
  handle(IPC.aiGoTo, (id) => ai.goTo(validateBrowserId(id)))
  handle(IPC.aiOverlaySize, (part, size) =>
    ai.setSize(validateOverlayPart(part), validateOverlaySize(size)),
  )
  handle(IPC.aiMovePanel, (dx, dy) =>
    ai.movePanel(validateOffset(dx, 'dx'), validateOffset(dy, 'dy')),
  )
  handle(IPC.aiRaisePanel, (raised) => ai.raisePanel(validateBoolean(raised)))
  handle(IPC.accountTypesSetMcp, (id, enabled) =>
    repo.setAccountTypeMcp(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.accountTypesSetPageControl, (id, enabled) =>
    repo.setAccountTypePageControl(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.accountTypesSetAiNotes, (id, notes) =>
    repo.setAccountTypeAiNotes(validateId(id), validateAiNotes(notes)),
  )
  handle(IPC.accountsSetMcp, (id, enabled) =>
    repo.setAccountMcp(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.mcpStatus, () => mcp.status())
  handle(IPC.mcpSetEnabled, (enabled) => mcp.setEnabled(validateBoolean(enabled)))
  handle(IPC.mcpSetPort, (port) => mcp.setPort(validatePort(port)))
  handle(IPC.mcpRegenerateToken, () => mcp.regenerateToken())
  handle(IPC.mcpAudit, (limit) => mcp.audit(validateAuditLimit(limit)))
}
