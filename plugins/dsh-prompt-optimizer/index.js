/**
 * Host half of the prompt optimizer.
 *
 * The Client button posts the current composer draft here. This route calls
 * the session's own selected model through the Harness LLM service and returns
 * the rewritten prompt without adding anything to the conversation log.
 */

import { randomUUID } from 'node:crypto'

const ROUTE_PATH = '/api/prompt-optimizer/optimize'
const MAX_BODY_BYTES = 256 * 1024
const MAX_PROMPT_CHARS = 16_000
const MAX_OUTPUT_TOKENS = 8_192
const REQUEST_TIMEOUT_MS = 90_000

const SYSTEM_PROMPT = [
  'You are a prompt optimization assistant.',
  'Rewrite the user\'s draft into a clearer, more effective prompt for an AI assistant.',
  '',
  'Rules:',
  '- Reply in the same language as the draft.',
  '- Preserve the user\'s goal, facts, names, numbers, links, code, constraints, and requested output. Never invent facts, requirements, examples, links, or context.',
  '- Make the goal explicit. Organize the request with short sections or bullets when that improves clarity, and make the expected deliverable or output format explicit when the draft implies one.',
  '- Remove redundancy, vagueness, politeness filler, and contradictions without changing intent.',
  '- Do not answer or carry out the request. Do not mention this optimization process or add commentary.',
  '- Return only the optimized prompt, ready to paste into a chat input. Do not wrap the whole reply in a code fence.',
  '- Keep it concise. Do not make it longer unless the added structure materially improves clarity.',
].join('\n')

export const name = 'dsh-prompt-optimizer'
export const inject = ['agents', 'llm', 'webServer']

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBoundedBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function errorText(error) {
  if (error instanceof Error && error.message) return error.message
  return String(error)
}

function responseError(res, status, code, message) {
  sendJson(res, status, { ok: false, code, message })
}

function currentRoute(agent) {
  let current
  try {
    current = agent.model?.current?.()
  } catch {
    current = undefined
  }
  const routed = agent.session.requestHeader()?.config
  return {
    provider: current?.provider ?? routed?.provider ?? agent.options.provider,
    model: current?.model ?? routed?.model ?? agent.options.model,
  }
}

function textFromStream(stream) {
  return (async () => {
    const partials = new Map()
    const order = []
    const ensure = (index, blockType = 'text') => {
      let partial = partials.get(index)
      if (partial === undefined) {
        partial = { blockType, text: '', closed: false }
        partials.set(index, partial)
        order.push(index)
      }
      return partial
    }
    let finish
    for await (const chunk of stream) {
      switch (chunk.type) {
        case 'block-start':
          ensure(chunk.index, chunk.blockType)
          break
        case 'text-delta': {
          const partial = ensure(chunk.index, 'text')
          if (!partial.closed) partial.text += chunk.text
          break
        }
        case 'block-end': {
          const partial = ensure(chunk.index, chunk.block.type)
          if (!partial.closed) {
            partial.closed = true
            if (chunk.block.type === 'text') {
              partial.blockType = 'text'
              partial.text = chunk.block.text
            }
          }
          break
        }
        case 'finish':
          finish = chunk.reason
          break
        default:
          break
      }
    }
    if (finish !== undefined && (finish.kind === 'error' || finish.kind === 'aborted')) {
      const failure = finish.failure
      const error = new Error(failure?.message || 'The model did not complete the prompt rewrite')
      if (failure?.code) error.code = failure.code
      throw error
    }
    if (finish?.kind === 'max-tokens') {
      throw new Error('The optimized prompt reached the output limit. Shorten the draft and try again.')
    }
    const text = order
      .map(index => partials.get(index))
      .filter(partial => partial.blockType === 'text')
      .map(partial => partial.text)
      .join('\n\n')
      .trim()
    if (text.length === 0) throw new Error('The model returned an empty optimized prompt.')
    return text
  })()
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    auth: 'required',
    handler: async (req, res, peer) => {
      if (peer?.principal.kind !== 'owner') {
        responseError(res, 403, 'forbidden', 'Owner access is required.')
        return
      }
      if (req.method !== 'POST') {
        res.setHeader('allow', 'POST')
        responseError(res, 405, 'method-not-allowed', 'Use POST.')
        return
      }
      const mediaType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
      if (mediaType !== 'application/json') {
        responseError(res, 415, 'unsupported-media-type', 'Content-Type must be application/json.')
        return
      }

      let bodyText
      try {
        bodyText = await readBoundedBody(req)
      } catch {
        responseError(res, 400, 'bad-request', 'The request body could not be read.')
        return
      }
      if (bodyText === null) {
        responseError(res, 413, 'payload-too-large', 'The request body is too large.')
        return
      }
      let body
      try {
        body = JSON.parse(bodyText)
      } catch {
        responseError(res, 400, 'bad-request', 'The request body must be JSON.')
        return
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        responseError(res, 400, 'bad-request', 'The request body must be a JSON object.')
        return
      }
      if (typeof body.sessionId !== 'string' || body.sessionId.length === 0) {
        responseError(res, 400, 'bad-request', 'sessionId must be a non-empty string.')
        return
      }
      if (typeof body.prompt !== 'string') {
        responseError(res, 400, 'bad-request', 'prompt must be a string.')
        return
      }
      const prompt = body.prompt.trim()
      if (prompt.length === 0) {
        responseError(res, 400, 'bad-request', 'prompt must not be empty.')
        return
      }
      if (prompt.length > MAX_PROMPT_CHARS) {
        responseError(res, 413, 'prompt-too-long', `The prompt is longer than the ${MAX_PROMPT_CHARS}-character limit.`)
        return
      }
      const agent = ctx.agents.get(body.sessionId)
      if (agent === undefined) {
        responseError(res, 404, 'session-not-active', 'The conversation is not active.')
        return
      }
      const route = currentRoute(agent)
      if (typeof route.provider !== 'string' || typeof route.model !== 'string') {
        responseError(res, 400, 'no-model-route', 'No model is selected for this conversation.')
        return
      }

      const controller = new AbortController()
      let timedOut = false
      const timeout = setTimeout(() => {
        timedOut = true
        controller.abort(new Error('Prompt optimization timed out'))
      }, REQUEST_TIMEOUT_MS)
      timeout.unref?.()
      const onClose = () => {
        if (!res.writableEnded) controller.abort(new Error('The client closed the prompt optimization request'))
      }
      res.once('close', onClose)

      try {
        const call = await ctx.llm.prepareCall({
          provider: route.provider,
          model: route.model,
          maxTokens: MAX_OUTPUT_TOKENS,
        }, controller.signal)
        const message = {
          id: randomUUID(),
          role: 'user',
          source: { kind: 'user' },
          content: [{ type: 'text', text: prompt }],
        }
        const optimized = await textFromStream(call.stream({
          ...call.config,
          messages: [message],
          system: SYSTEM_PROMPT,
          purpose: 'prompt-optimizer',
          signal: controller.signal,
        }))
        if (!res.writableEnded && !res.destroyed) {
          sendJson(res, 200, {
            ok: true,
            optimized,
            provider: route.provider,
            model: route.model,
          })
        }
      } catch (error) {
        if (!res.writableEnded && !res.destroyed) {
          const status = timedOut ? 504 : 502
          const code = timedOut ? 'timeout' : (error?.code ?? 'optimization-failed')
          const message = timedOut
            ? 'Prompt optimization timed out. Please try again.'
            : errorText(error).slice(0, 800)
          if (!controller.signal.aborted) {
            console.warn(`[dsh-prompt-optimizer] ${message}`)
          }
          responseError(res, status, code, message)
        }
      } finally {
        clearTimeout(timeout)
        res.off('close', onClose)
      }
    },
  }), 'prompt-optimizer: authenticated optimize route')
}
