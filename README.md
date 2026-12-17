# Delete archived sessions

Adds a **Delete session** action to an archived conversation's `…` menu. Clicking it permanently deletes the conversation's stored history and removes it from the archive list.

## What it does

- Shows **Delete session** only in the menu of an *archived* conversation.
- Permanently deletes the session's stored log (it cannot be recovered afterwards).
- Also removes the session from the archive set, the pin set, and its workspace account.

## How to use

1. In the sidebar, switch the view filter to **Archived only** (or show archived).
2. Hover an archived conversation and open its `…` menu.
3. Click **Delete session** (删除会话).

The same operation is also available as:

- Slash command: `/delete-archived-session <session-id>`
- Agent tool: `delete_archived_session`

## Installation

No build step is required: the plugin is a plain folder that DeepSeek Harness installs directly. It declares `engines.dsh: ^0.3.0-rc.3`, so the target computer must run DeepSeek Harness `0.3.0-rc.3` (or a compatible 0.3.x).

### From a local folder

1. Copy the whole `delete-archived-sessions` folder to a stable location on the target computer, for example `D:\plugins\delete-archived-sessions`. Keep these files together:
   - `package.json`, `cordis.patch.yml`, `index.js`, `client.js`
   - `locale\` (`en.json`, `zh.json`), `icon.svg`, `README.md`
2. Open DeepSeek Harness and go to the sidebar **Plugins** page (插件).
3. Click **Add plugin** (添加插件), or use its arrow menu → **Install a third-party plugin** (安装第三方插件).
4. Enter the folder's absolute path, for example `D:\plugins\delete-archived-sessions`, and confirm.

The plugin appears in the list and is enabled automatically. A folder install links to that folder, so leave it in place afterwards.

### From a tarball

Pack the folder once, then install the `.tgz` file on the target computer:

```powershell
cd D:\...\delete-archived-sessions
npm pack
```

Copy the produced `local-delete-archived-sessions-1.0.0.tgz` (the exact name may differ) to the target computer, then enter its absolute path in the same **Add plugin** dialog. A tarball install unpacks into the profile, so the `.tgz` file can be removed afterwards.

## Safety

Only archived sessions can be deleted. Live sessions are refused, and the operation verifies that it deletes only the session's own storage directory before removing files.
