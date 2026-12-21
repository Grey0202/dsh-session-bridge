import { randomUUID } from 'node:crypto'

export const inject = ['tools', 'sessionController']

export function apply(ctx) {
  ctx.effect(() => {
    const disposeSend = ctx.tools.register({
      name: 'session_send',
      description:
        'Inject a user message into another existing DSH session (resumes the target session if idle, or queues/steers if running). Only call when the user explicitly asks to forward or send a message to another session.',
      parameters: {
        type: 'object',
        properties: {
          session_id: {
            type: 'string',
            description: 'Target Session ID (e.g. session-xxxx). Must not be the current session.',
          },
          message: {
            type: 'string',
            description: 'Message text to inject into the target session.',
          },
          mode: {
            type: 'string',
            enum: ['queue', 'steer'],
            description: 'Delivery mode: "queue" (default, wait for current turn) or "steer" (interrupt/steer).',
          },
          prefix_sender: {
            type: 'boolean',
            description: 'Whether to prepend a short source session tag (default: true).',
          },
        },
        required: ['session_id', 'message'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            accepted: { type: 'boolean' },
            sessionId: { type: 'string' },
            mode: { type: 'string' },
            requestId: { type: 'string' },
            targetWasRunning: { type: 'boolean' },
          },
          required: ['accepted', 'sessionId', 'mode', 'requestId', 'targetWasRunning'],
          additionalProperties: false,
        },
        render(_args, value) {
          const v = /** @type {any} */ (value)
          const status = v.targetWasRunning ? 'running (queued/steered)' : 'idle (resumed & started)'
          return [
            {
              type: 'text',
              text: `Delivered message to ${v.sessionId} (mode=${v.mode}, target=${status}, requestId=${v.requestId}).`,
            },
          ]
        },
      },
      async execute(rawArgs, exec) {
        const args = /** @type {any} */ (rawArgs ?? {})
        const sessionId = typeof args.session_id === 'string' ? args.session_id.trim() : ''
        const message = typeof args.message === 'string' ? args.message.trim() : ''
        const mode = args.mode === 'steer' ? 'steer' : 'queue'
        const prefixSender = args.prefix_sender !== false

        if (!sessionId) {
          throw new Error('session_id is required')
        }
        if (!message) {
          throw new Error('message is required')
        }
        const callerId = exec.agent?.id
        if (callerId && callerId === sessionId) {
          throw new Error('Cannot send a message to the current session itself (prevents self-recursion).')
        }

        const state = await ctx.sessionController.state({ sessionId }, exec.signal)
        const finalText = prefixSender && callerId
          ? `[Forwarded from ${callerId}]\n${message}`
          : message
        const requestId = `bridge-${randomUUID()}`

        await ctx.sessionController.prompt(
          {
            requestId,
            sessionId,
            mode,
            content: [{ type: 'text', text: finalText }],
          },
          exec.signal,
        )

        return {
          accepted: true,
          sessionId,
          mode,
          requestId,
          targetWasRunning: Boolean(state?.running),
        }
      },
    })

    const disposeList = ctx.tools.register({
      name: 'session_list_recent',
      description: 'List recent DSH sessions (id, cwd, running status, updatedAt) to find a target session_id before calling session_send.',
      parameters: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Maximum number of recent sessions to return (default: 15, max: 50).',
          },
          query: {
            type: 'string',
            description: 'Optional case-insensitive substring filter on sessionId, cwd, or title.',
          },
        },
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            total: { type: 'integer' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sessionId: { type: 'string' },
                  title: { type: 'string' },
                  cwd: { type: 'string' },
                  running: { type: 'boolean' },
                  updatedAt: { type: 'string' },
                },
                required: ['sessionId', 'title', 'cwd', 'running', 'updatedAt'],
                additionalProperties: false,
              },
            },
          },
          required: ['total', 'items'],
          additionalProperties: false,
        },
        render(_args, value) {
          const v = /** @type {any} */ (value)
          const lines = v.items.map(
            (it) => `- ${it.sessionId} | ${it.title} | ${it.cwd} | ${it.running ? 'running' : 'idle'} | ${it.updatedAt}`,
          )
          return [{ type: 'text', text: lines.length ? lines.join('\n') : 'No matching sessions found.' }]
        },
      },
      async execute(rawArgs, exec) {
        const args = /** @type {any} */ (rawArgs ?? {})
        const limit = Math.min(Math.max(Number(args.limit) || 15, 1), 50)
        const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''

        const res = await ctx.sessionController.list({}, exec.signal)
        const all = (res?.items ?? []).filter((it) => !it.parentSessionId && !it.blank)
        const filtered = all.filter((it) => {
          if (!query) return true
          const title = String(it.projections?.values?.title ?? '').toLowerCase()
          const cwd = String(it.cwd ?? '').toLowerCase()
          return it.sessionId.toLowerCase().includes(query) || title.includes(query) || cwd.includes(query)
        })

        const items = filtered.slice(0, limit).map((it) => ({
          sessionId: it.sessionId,
          title: String(it.projections?.values?.title ?? '(untitled)'),
          cwd: String(it.cwd ?? '?'),
          running: Boolean(it.running),
          updatedAt: new Date(it.updatedAt).toISOString(),
        }))

        return { total: filtered.length, items }
      },
    })

    return () => {
      disposeSend()
      disposeList()
    }
  })
}
