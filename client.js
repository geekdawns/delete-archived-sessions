/**
 * Client half: adds a "Delete session" item to an archived session's "..." menu.
 * The item renders only when the session is in the registry-global archive set
 * and triggers the Host command through the client Remote commands namespace.
 */
window.__ModuleLoader__.load({
  id: '@local/delete-archived-sessions',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const ITEM_CSS = [
      '.dsh-delete-session-item {',
      '  display: flex; align-items: center; gap: 6px; width: 100%;',
      '  min-height: var(--dsh-menu-row-height, 34px); padding: 6px 8px;',
      '  border: none; border-radius: var(--dsw-radius-md, 6px); background: transparent;',
      '  cursor: pointer; font-family: inherit; font-size: 13px; line-height: 20px;',
      '  color: var(--dsw-alias-state-error-primary, #d64545); text-align: left;',
      '}',
      '.dsh-delete-session-item:hover:not(:disabled),',
      '.dsh-delete-session-item:focus-visible:not(:disabled) {',
      '  background: var(--dsw-alias-interactive-bg-hover-danger, rgba(214, 69, 69, 0.12)); outline: none;',
      '}',
      '.dsh-delete-session-icon {',
      '  display: inline-flex; flex: none; width: 14px; height: 14px;',
      '  align-items: center; justify-content: center; color: inherit;',
      '}',
      '.dsh-delete-session-icon svg { width: 14px; height: 14px; }',
      '.dsh-delete-session-label {',
      '  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;',
      '}',
      '.dsh-delete-session-separator {',
      '  height: 0.5px; margin: 3px 8px; background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.12));',
      '}',
    ].join('')

    function TrashIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', { d: 'M3 6h18' }),
        h('path', { d: 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2' }),
        h('path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }),
        h('path', { d: 'M10 11v6M14 11v6' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands'],
      apply(ctx) {
        const NS = 'delete-archived-sessions'
        ctx.locale.register(NS, 'en', { 'menu.delete': 'Delete session' })
        ctx.locale.register(NS, 'zh', { 'menu.delete': '删除会话' })
        const t = ctx.locale.bind(NS)

        function reportError(message) {
          console.error('delete-archived-sessions:', message)
          try {
            window.alert(`删除失败：${message}`)
          } catch {
            // ignore: alert may be unavailable
          }
        }

        async function deleteSession(currentSessionId, archivedSessionId) {
          const commands = ctx.remote.commands

          if (commands === undefined) {
            reportError('remote.commands 服务不可用')
            return
          }
          if (typeof currentSessionId !== 'string') {
            reportError(`找不到当前会话 (currentSessionId=${String(currentSessionId)})`)
            return
          }

          try {
            const line = `/delete-archived-session ${archivedSessionId}`
            const result = await commands.execute(currentSessionId, line, [])
            console.log('delete-archived-sessions: execute result', result)

            if (result === undefined) {
              reportError('命令未解析')
              return
            }
            if (result.ok === false) {
              reportError(`RPC 错误: ${JSON.stringify(result.error)}`)
              return
            }
            if (result.value === undefined) {
              reportError('未知命令')
              return
            }
            const cmdResult = result.value.result
            if (cmdResult.kind === 'error') {
              reportError(`处理失败: ${cmdResult.text}`)
            }
          } catch (error) {
            reportError(error && error.message ? error.message : String(error))
          }
        }

        function DeleteMenuItem(props) {
          const { sessionId, useMenuOpenState, useWorkspaces, useSessions } = props
          const [, setMenuOpen] = useMenuOpenState()
          const archivedIds = useWorkspaces(state => state.archivedSessionIds)
          const currentSessionId = useSessions((state) => {
            for (const session of Object.values(state.byId)) {
              if ((session.retainedBy && session.retainedBy.mainView) > 0) return session.id
            }
            return undefined
          })

          if (!Array.isArray(archivedIds) || !archivedIds.includes(sessionId)) return null

          return h('div', { style: { position: 'relative' } },
            h('style', { dangerouslySetInnerHTML: { __html: ITEM_CSS } }),
            h('div', { role: 'separator', className: 'dsh-delete-session-separator' }),
            h('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dsh-delete-session-item',
              onClick: () => {
                setMenuOpen(false)
                void deleteSession(currentSessionId, sessionId)
              },
            },
              h('span', { className: 'dsh-delete-session-icon' }, h(TrashIcon)),
              h('span', { className: 'dsh-delete-session-label' }, t('menu.delete')),
            ),
          )
        }

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register(
          {
            name: 'sidebar.workspaces.session.menu.item',
            id: 'delete-archived-session',
            order: 700,
          },
          (props) => h(DeleteMenuItem, {
            sessionId: props.sessionId,
            useMenuOpenState: props.useMenuOpenState,
            useWorkspaces: props.useWorkspaces,
            useSessions: props.useSessions,
          }),
        ))
      },
    }
  },
})
