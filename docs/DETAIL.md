# Session bridge (`@local/dsh-session-bridge`)

Provides two host tools for cross-session orchestration:

- `session_list_recent`: List recent root DSH sessions (`sessionId`, `title`, `cwd`, `running`, `updatedAt`) with optional keyword filtering.
- `session_send`: Inject a message into another existing DSH session via `ctx.sessionController.prompt` (resumes idle sessions automatically; queues or steers running sessions).

## Safety notes

- Sending to the current session itself is blocked to prevent self-recursion.
- Only call `session_send` when explicitly instructed by the user.
