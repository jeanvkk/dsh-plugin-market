window.__ModuleLoader__.load({
  id: '@jeanvkk/dsh-prompt-optimizer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'promptOptimizer'
    const MAX_PROMPT_CHARS = 16_000
    const SUCCESS_NOTICE_MS = 10_000
    const ERROR_NOTICE_MS = 8_000
    const INFO_NOTICE_MS = 4_000

    const dictionaries = {
      en: {
        shortIdle: 'Optimize',
        shortBusy: 'Optimizing',
        shortDone: 'Optimized',
        optimize: 'Optimize prompt',
        optimizing: 'Optimizing prompt',
        optimized: 'Prompt optimized',
        empty: 'Type a prompt first',
        busy: 'Wait for the current submission to finish',
        references: 'Remove @ references before optimizing',
        changed: 'The draft changed while optimizing, so the result was not applied.',
        timeout: 'Prompt optimization timed out. Please try again.',
        failed: 'Could not optimize the prompt. Please try again.',
        tooLong: 'The draft is longer than 16,000 characters. Shorten it and try again.',
        sessionInactive: 'This conversation is no longer active. Please try again.',
        noModel: 'No model is available for this conversation.',
        forbidden: 'You do not have permission to do that.',
        restore: 'Restore original',
        restored: 'Original restored.',
        restoreUnavailable: 'The draft changed, so it cannot be restored automatically.',
      },
      zh: {
        shortIdle: '优化',
        shortBusy: '优化中',
        shortDone: '已优化',
        optimize: '优化提示词',
        optimizing: '正在优化提示词',
        optimized: '提示词已优化',
        empty: '先输入要优化的提示词',
        busy: '请等待当前提交完成',
        references: '当前输入包含 @ 引用，请先移除后再优化',
        changed: '优化期间原文已修改，结果未覆盖你的输入',
        timeout: '提示词优化超时，请重试',
        failed: '提示词优化失败，请重试',
        tooLong: '草稿超过 16,000 字符，请缩短后再试',
        sessionInactive: '当前会话已不活跃，请重试',
        noModel: '当前会话没有可用的模型',
        forbidden: '当前账户无权执行此操作',
        restore: '还原原文',
        restored: '已还原原文',
        restoreUnavailable: '草稿已修改，无法自动还原原文',
      },
    }

    const errorKeyByCode = {
      timeout: 'timeout',
      'prompt-too-long': 'tooLong',
      'payload-too-large': 'tooLong',
      'session-not-active': 'sessionInactive',
      'no-model-route': 'noModel',
      forbidden: 'forbidden',
    }

    const css = [
      '.dsh-po-wrap { position: relative; display: inline-flex; align-items: center; gap: 2px; flex: none; }',
      '.dsh-po-button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 28px; padding: 0 8px; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color 120ms ease, color 120ms ease; }',
      '.dsh-po-button:hover:not([aria-disabled="true"]) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }',
      '.dsh-po-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.dsh-po-button[aria-disabled="true"] { opacity: 0.4; cursor: default; }',
      '.dsh-po-button[data-state="loading"] { opacity: 0.85; cursor: progress; color: var(--dsw-alias-brand-primary); }',
      '.dsh-po-button[data-state="success"] { color: var(--dsw-alias-state-success-primary); }',
      '.dsh-po-button[data-state="error"] { color: var(--dsw-alias-state-error-primary); }',
      '.dsh-po-icon { display: block; width: 15px; height: 15px; flex: none; overflow: visible; }',
      '.dsh-po-spin { animation: dsh-po-spin 0.9s linear infinite; transform-origin: 50% 50%; }',
      '@keyframes dsh-po-spin { to { transform: rotate(360deg); } }',
      '@media (prefers-reduced-motion: reduce) { .dsh-po-spin { animation: none; } }',
      '.dsh-po-restore { height: 28px; padding: 0 5px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; cursor: pointer; }',
      '.dsh-po-restore:hover { background: var(--dsw-alias-bg-layer-2); }',
      '.dsh-po-restore:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.dsh-po-message { position: absolute; right: 0; bottom: calc(100% + 10px); z-index: 30; box-sizing: border-box; width: max-content; max-width: min(320px, calc(100vw - 32px)); padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; font-weight: 400; text-align: left; white-space: normal; overflow-wrap: anywhere; pointer-events: none; }',
      '.dsh-po-message[data-tone="error"] { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }',
      '.dsh-po-detail { display: block; margin-top: 4px; max-height: 64px; overflow: auto; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 16px; overflow-wrap: anywhere; }',
      '.dsh-po-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }',
    ].join('\n')

    function PromptIcon({ state }) {
      if (state === 'loading') {
        return h('svg', {
          viewBox: '0 0 20 20', width: 15, height: 15, fill: 'none',
          className: 'dsh-po-icon dsh-po-spin', 'aria-hidden': true,
        },
        h('circle', { cx: 10, cy: 10, r: 6.5, stroke: 'currentColor', strokeOpacity: 0.28, strokeWidth: 2 }),
        h('path', {
          d: 'M10 3.5a6.5 6.5 0 0 1 6.49 6.12', stroke: 'currentColor',
          strokeWidth: 2, strokeLinecap: 'round',
        }))
      }
      if (state === 'success') {
        return h('svg', {
          viewBox: '0 0 20 20', width: 15, height: 15, fill: 'none',
          className: 'dsh-po-icon', 'aria-hidden': true,
        },
        h('path', {
          d: 'M4.25 10.25l3.55 3.55 7.95-8', stroke: 'currentColor', strokeWidth: 2,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
      }
      return h('svg', {
        viewBox: '0 0 20 20', width: 15, height: 15, fill: 'none',
        className: 'dsh-po-icon', 'aria-hidden': true,
      },
      h('path', {
        d: 'M8.25 3.25c.22 2.68 1.57 4.03 4.25 4.25-2.68.22-4.03 1.57-4.25 4.25-.22-2.68-1.57-4.03-4.25-4.25 2.68-.22 4.03-1.57 4.25-4.25Z',
        fill: 'currentColor',
      }),
      h('path', {
        d: 'M13.9 11.1c.14 1.68.97 2.51 2.65 2.65-1.68.14-2.51.97-2.65 2.65-.14-1.68-.97-2.51-2.65-2.65 1.68-.14 2.51-.97 2.65-2.65Z',
        fill: 'currentColor', opacity: 0.7,
      }))
    }

    function makePromptOptimizer(t) {
      return function PromptOptimizerButton(props) {
        const input = props.useInput(s => s)
        const inputActions = props.inputActions
        const sessionId = props.sessionId
        const [status, setStatus] = React.useState('idle')
        const [notice, setNotice] = React.useState(null)
        const [restore, setRestore] = React.useState(null)
        const requestRef = React.useRef(null)
        const timerRef = React.useRef(null)
        const inputRef = React.useRef(input)
        inputRef.current = input

        React.useEffect(() => {
          setStatus('idle')
          setNotice(null)
          setRestore(null)
          return () => {
            if (requestRef.current !== null) {
              requestRef.current.cancelled = true
              requestRef.current.controller.abort()
              requestRef.current = null
            }
            if (timerRef.current !== null) {
              clearTimeout(timerRef.current)
              timerRef.current = null
            }
          }
        }, [sessionId])

        if (input === undefined || inputActions === undefined) return null

        const phase = input.phase
        const hasReferences = (input.occurrences?.length ?? 0) > 0
        const hasText = input.draft.trim().length > 0
        const tooLong = hasText && input.draft.trim().length > MAX_PROMPT_CHARS
        const busy = status === 'loading'
        const enabled = phase === 'plain' && hasText && !hasReferences && !tooLong && !busy
        const state = busy ? 'loading' : status === 'success' ? 'success' : status === 'error' || notice?.tone === 'error' ? 'error' : 'idle'
        const label = busy ? t('shortBusy') : status === 'success' ? t('shortDone') : t('shortIdle')
        const hint = busy
          ? t('optimizing')
          : status === 'success'
            ? t('optimized')
            : hasReferences
              ? t('references')
              : !hasText
                ? t('empty')
                : tooLong
                  ? t('tooLong')
                  : phase !== 'plain'
                    ? t('busy')
                    : t('optimize')
        const liveText = busy ? t('optimizing') : status === 'success' ? t('optimized') : ''

        function clearTimer() {
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
        }

        function showBlocked(text) {
          clearTimer()
          setStatus(currentStatus => currentStatus === 'error' ? 'idle' : currentStatus)
          setNotice({ tone: 'info', text })
          timerRef.current = setTimeout(() => {
            timerRef.current = null
            setNotice(null)
          }, INFO_NOTICE_MS)
        }

        function showError(text, detail, statusCode) {
          clearTimer()
          setStatus(statusCode)
          setNotice({ tone: 'error', text, ...(detail ? { detail } : {}) })
          timerRef.current = setTimeout(() => {
            timerRef.current = null
            setStatus(currentStatus => currentStatus === statusCode ? 'idle' : currentStatus)
            setNotice(null)
          }, ERROR_NOTICE_MS)
        }

        function restoreOriginal() {
          const snapshot = restore
          if (snapshot === null) return
          clearTimer()
          if (inputRef.current?.draft !== snapshot.optimized) {
            setRestore(null)
            setStatus(currentStatus => currentStatus === 'success' ? 'idle' : currentStatus)
            setNotice({ tone: 'info', text: t('restoreUnavailable') })
            timerRef.current = setTimeout(() => {
              timerRef.current = null
              setNotice(null)
            }, INFO_NOTICE_MS)
            return
          }
          inputActions.setDraft(snapshot.original)
          setRestore(null)
          setStatus('idle')
          setNotice({ tone: 'info', text: t('restored') })
          timerRef.current = setTimeout(() => {
            timerRef.current = null
            setNotice(null)
          }, INFO_NOTICE_MS)
        }

        async function optimize() {
          if (requestRef.current !== null) return
          const current = inputRef.current
          if (current === undefined) return
          if (current.phase !== 'plain') {
            showBlocked(t('busy'))
            return
          }
          if ((current.occurrences?.length ?? 0) > 0) {
            showBlocked(t('references'))
            return
          }
          if (current.draft.trim().length === 0) {
            showBlocked(t('empty'))
            return
          }
          if (current.draft.trim().length > MAX_PROMPT_CHARS) {
            showBlocked(t('tooLong'))
            return
          }

          clearTimer()
          setNotice(null)
          setRestore(null)
          const draft = current.draft
          const draftRev = current.draftRev
          const request = { controller: new AbortController(), cancelled: false }
          requestRef.current = request
          let timedOut = false
          const requestTimeout = setTimeout(() => {
            timedOut = true
            request.controller.abort()
          }, 100_000)
          setStatus('loading')

          try {
            const response = await fetch('/api/prompt-optimizer/optimize', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ sessionId, prompt: draft }),
              signal: request.controller.signal,
            })
            const raw = await response.text()
            let data
            try {
              data = JSON.parse(raw)
            } catch {
              data = undefined
            }
            if (!response.ok || data?.ok !== true || typeof data.optimized !== 'string') {
              const failure = new Error(t('failed'))
              if (typeof data?.code === 'string') failure.code = data.code
              if (typeof data?.message === 'string') failure.detail = data.message
              throw failure
            }
            if (request.cancelled || requestRef.current !== request) return

            const live = inputRef.current
            if (live === undefined || live.draftRev !== draftRev || live.draft !== draft) {
              setStatus('idle')
              setNotice({ tone: 'info', text: t('changed') })
              timerRef.current = setTimeout(() => {
                timerRef.current = null
                setNotice(null)
              }, ERROR_NOTICE_MS)
              return
            }

            inputActions.setDraft(data.optimized)
            setStatus('success')
            setNotice(null)
            setRestore({ original: draft, optimized: data.optimized })
            timerRef.current = setTimeout(() => {
              timerRef.current = null
              setStatus(currentStatus => currentStatus === 'success' ? 'idle' : currentStatus)
              setRestore(null)
            }, SUCCESS_NOTICE_MS)
          } catch (error) {
            if (request.cancelled || requestRef.current !== request) return
            const code = typeof error?.code === 'string' ? error.code : undefined
            const labelKey = timedOut ? 'timeout' : (code && errorKeyByCode[code] ? errorKeyByCode[code] : 'failed')
            const detail = timedOut ? undefined : (typeof error?.detail === 'string' ? error.detail : error instanceof Error ? error.message : undefined)
            showError(t(labelKey), detail && detail !== t(labelKey) ? detail.slice(0, 800) : undefined, 'error')
          } finally {
            clearTimeout(requestTimeout)
            if (requestRef.current === request) requestRef.current = null
          }
        }

        return h(React.Fragment, null,
          h('style', { key: 'styles' }, css),
          h('span', { className: 'dsh-po-wrap' },
            h('button', {
              type: 'button',
              className: 'dsh-po-button',
              'aria-label': hint,
              'aria-disabled': !enabled,
              'aria-busy': busy,
              title: hint,
              'data-state': state,
              onClick: optimize,
            },
            h(PromptIcon, { state }),
            h('span', null, label)),
            restore !== null && h('button', {
              type: 'button',
              className: 'dsh-po-restore',
              title: t('restore'),
              onClick: restoreOriginal,
            }, t('restore')),
            notice !== null && h('span', {
              className: 'dsh-po-message',
              'data-tone': notice.tone,
              role: notice.tone === 'error' ? 'alert' : 'status',
            },
            notice.text,
            notice.detail ? h('span', { className: 'dsh-po-detail' }, notice.detail) : null),
            h('span', { className: 'dsh-po-sr', role: 'status', 'aria-live': 'polite' }, liveText)))
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'prompt-optimizer: locale')
        const t = ctx.locale.bind(NS)
        const PromptOptimizerButton = makePromptOptimizer(t)
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'prompt-optimizer.optimize',
          order: 10,
        }, PromptOptimizerButton))
      },
    }
  },
})
