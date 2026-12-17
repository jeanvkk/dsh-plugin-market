# Prompt optimizer

Adds a small **优化 / Optimize** button to the right side of the DeepSeek Harness composer toolbar, immediately before the model selector. This is the GitHub-distributed build, installed from the DSH plugin market.

## Changelog

- **1.0.1** — Marketplace update-path verification release.
- **1.0.0** — Initial GitHub-distributed release with prompt rewrite, localized errors, 16,000-character limit, and one-click restore.

## Use

1. Type a draft prompt (for example, “帮我写个函数，读 Excel 并汇总异常”).
2. Click **优化**. The button shows **优化中** while the selected model rewrites the draft.
3. When the request finishes, the composer is replaced with the structured prompt. A temporary **还原原文 / Restore original** action appears beside it for 10 seconds so the previous draft can be recovered. You can also edit the result before sending.

The button is shown as unavailable when the draft is empty, while the composer is busy submitting, when the draft is longer than 16,000 characters, or when the draft contains `@` references. Clicking the unavailable button or hovering it explains why. The last restriction protects reference chips: the composer replacement API only accepts plain text and would remove structured chips. The button remains keyboard-focusable so screen readers can announce the reason.

## Behavior

- Uses the current session's selected model route via the Harness LLM service.
- Sends only the draft text and a fixed rewriting instruction. It does not send conversation history.
- Adds no message or command record to the Session.
- Leaves image and file attachments untouched.
- If the draft changes while optimization is running, the result is discarded rather than overwriting newer input.
- After success, **还原原文** restores the previous draft if the current draft is still the generated prompt. The action disappears after 10 seconds or when you start another optimization.
- One click makes one additional model request. If the provider fails or times out, the draft is unchanged and the button shows a localized failure with the technical detail secondary.

## Remove

Disable the `dsh-prompt-optimizer` row in **Plugins**, or remove the bundle. This also unregisters its owner-only POST endpoint.
