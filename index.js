/**
 * Host half of the delete-archived-sessions bundle.
 *
 * Provides the single deletion operation and exposes it to both the agent
 * (a tool) and the Web UI (a slash command that the Client menu item calls
 * through `ctx.remote.commands.execute`). Only archived, inactive sessions can
 * be deleted; the registry accounting is cleaned after the stored log is removed.
 */
import { rm } from 'node:fs/promises'
import path from 'node:path'

export const inject = ['tools', 'commands']

export function apply(ctx) {
  /**
   * Permanently delete one archived session.
   * @param sessionId - the archived session to delete.
   * @returns a plain result describing the deletion.
   */
  async function deleteArchivedSession(sessionId) {
    const id = String(sessionId)
    const workspaceRegistry = ctx.get('workspaceRegistry')
    if (workspaceRegistry === undefined) {
      throw new Error('the workspace registry is unavailable, so archived sessions cannot be deleted')
    }

    // Safety: only archived sessions may be deleted.
    const archived = workspaceRegistry.archivedSessionIds
    if (!Array.isArray(archived) || !archived.includes(id)) {
      throw new Error(`session "${id}" is not archived`)
    }

    // Safety: never delete a session that is still live.
    const sessions = ctx.get('sessions')
    if (sessions !== undefined && sessions.get(id) !== undefined) {
      throw new Error(`session "${id}" is still live; archive it before deleting it`)
    }

    // Remember which workspaces account this session before its files disappear.
    const accounting = []
    for (const workspace of workspaceRegistry.list()) {
      if (workspace.sessionIds.includes(id)) accounting.push(workspace)
    }

    // Locate the stored log through the persistence backend.
    const persistence = ctx.get('sessionPersistence')
    if (persistence === undefined) {
      throw new Error('session persistence is unavailable')
    }
    const snapshot = await persistence.stat(id)
    const filePath = snapshot !== undefined && snapshot.location !== undefined ? snapshot.location.path : undefined
    if (typeof filePath !== 'string' || filePath.length === 0) {
      throw new Error(`session "${id}" has no stored files to delete`)
    }

    // The log lives in a directory named after the session id; delete only that.
    const sessionDir = path.dirname(filePath)
    if (path.basename(sessionDir) !== id) {
      throw new Error(`refusing to delete an unexpected directory: "${sessionDir}"`)
    }

    // Remove the stored log FIRST so a failure here leaves the session still
    // archived (retryable) instead of half-cleaned; then drop the registry
    // accounting (workspace, pin, archive).
    for (let attempt = 0; ; attempt++) {
      try {
        await rm(sessionDir, { recursive: true, force: true })
        break
      } catch (error) {
        if (attempt >= 3) throw error
        await new Promise(resolve => setTimeout(resolve, 200 * (attempt + 1)))
      }
    }
    for (const workspace of accounting) {
      await workspace.detachSession(id)
    }
    await workspaceRegistry.unpinSession(id)
    await workspaceRegistry.unarchiveSession(id)

    // Best-effort: drop the session's projection-cache record (the per-session
    // file under storages/session_projcache/sessions plus its index entry), so no
    // stale cache files remain after deletion.
    try {
      const storageDomain = ctx.get('storageDomain')
      const projCache = storageDomain === undefined ? undefined : storageDomain.get('session_projcache')
      if (projCache !== undefined) {
        await projCache.table('sessions').delete(id)
      }
    } catch (error) {
      console.error('delete-archived-sessions: projection cache cleanup failed', error)
    }

    // Notify the session list that this session is gone, so the client drops it
    // from the sidebar instead of leaving a stale "ungrouped" row.
    try {
      ctx.emit('api-session/removed', id)
    } catch (error) {
      console.error('delete-archived-sessions: session-removed emission failed', error)
    }

    return { session_id: id, deleted: true }
  }

  // Slash command: the Web UI menu item and a user can both trigger this.
  ctx.commands.register({
    name: 'delete-archived-session',
    description: 'Permanently delete an archived conversation by session id.',
    input: { hint: '<session-id>' },
    handler(invocation) {
      const id = invocation.rawInput.trim()
      if (id.length === 0) return { kind: 'error', text: 'a session id is required' }
      return deleteArchivedSession(id).then(
        () => ({ kind: 'success', text: `deleted archived session ${id}` }),
        (error) => ({
          kind: 'error',
          text: error instanceof Error ? error.message : String(error),
        }),
      )
    },
  })

  // Agent tool: lets the model delete an archived conversation when asked.
  // Registered as a raw ToolDefinition (JSON Schema parameters/output) so the
  // bundle needs no runtime import from a shipped package.
  ctx.tools.register({
    name: 'delete_archived_session',
    host: 'independent',
    description: 'Permanently delete an archived conversation by its session id. Only archived sessions can be deleted; the session cannot be recovered afterwards.',
    parameters: {
      type: 'object',
      properties: {
        session_id: {
          type: 'string',
          description: 'The session id of an archived conversation to delete.',
        },
      },
      required: ['session_id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          session_id: { type: 'string' },
          deleted: { type: 'boolean' },
        },
        required: ['session_id', 'deleted'],
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      if (args === null || typeof args !== 'object' || typeof args.session_id !== 'string' || args.session_id.length === 0) {
        throw new Error('session_id must be a non-empty string')
      }
      return await deleteArchivedSession(args.session_id)
    },
  })
}
