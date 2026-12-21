# dsh-session-bridge

A lightweight DeepSeek Harness (DSH) host plugin that lets an agent list recent root sessions and inject messages into another existing DSH session.

## Tools

- **`session_list_recent`**: List recent root DSH sessions (`sessionId`, `title`, `cwd`, `running`, `updatedAt`) with optional substring filtering.
- **`session_send`**: Inject a message into another existing DSH session via `ctx.sessionController.prompt` (automatically resumes idle sessions; queues or steers running sessions).

## Safety

- Refuses to send a message to the caller's own session (prevents self-recursion).
- Prepends `[Forwarded from <callerId>]` by default so the target session sees message provenance.
- Intended to be invoked only when explicitly requested by the user.

## Install in DSH

Install via DSH Plugin Manager from GitHub:

```text
github:Grey0202/dsh-session-bridge
```

Or from a local checkout:

```bash
git clone https://github.com/Grey0202/dsh-session-bridge.git
```

Then install the local directory path in DSH Plugin Manager.

## Compatibility

- `engines.dsh`: `^0.3.0-rc.4`
- Zero runtime dependencies; host-only ESM bundle.

## License

MIT
