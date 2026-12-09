import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Status } from '../types'

const status = atom({ plugin: 'prompt-master', key: 'status' } as const, 'idle' as Status)
const original = atom({ plugin: 'prompt-master', key: 'original' } as const, null as string | null)

const SYSTEM = `Ти — Prompt Master, експерт із промпт-інжинірингу для Claude Code.
Перепиши сирий промпт користувача так, щоб Claude виконав задачу краще:
- збережи намір, мову і всі конкретні деталі (назви файлів, імена, числа);
- сформулюй чітку мету і очікуваний результат;
- додай контекст, обмеження і критерії готовності, які прямо випливають із тексту;
- розбий складну задачу на кроки, якщо це допомагає;
- нічого не вигадуй: якщо бракує важливих даних, додай наприкінці коротке "Якщо неясно — спитай мене про: ...";
- не роздувай: коротка задача лишається короткою.
Відповідай ЛИШЕ переписаним промптом, без пояснень, лапок і заголовків на кшталт "Ось промпт".`

async function improve($: EngineInterface) {
  if ((await read($, status)) === 'busy') return
  const { text } = await $.prompt.read()
  const raw = text.trim()
  if (!raw) {
    $.ui.toast('Prompt Master: спершу напиши промпт у полі введення')
    return
  }
  await update($, status, () => 'busy')
  $.ui.status('✨ Prompt Master переписує…')
  try {
    const res = await $.model.complete({
      model: 'sonnet',
      system: SYSTEM,
      prompt: `Сирий промпт:\n<<<\n${raw}\n>>>`,
      maxTokens: 2048,
      timeoutMs: 60000,
    })
    if (!res.isAnswered || !res.text.trim()) {
      $.ui.toast(`Prompt Master: не вийшло (${res.isAnswered ? 'порожня відповідь' : res.reason})`)
      return
    }
    await update($, original, () => text)
    await $.prompt.fill({ text: res.text.trim(), mode: 'replace' })
    $.ui.toast('✨ Промпт покращено. Перевір і надсилай')
  } finally {
    await update($, status, () => 'idle')
    $.ui.status(undefined)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-master',
      description: 'Переписати промпт у полі введення на кращий',
    })
    await update($, status, () => 'idle')
    return next(e)
  })

  on('command.run', { command: 'prompt-master' }, async $ => {
    void improve($)
    return { text: 'Prompt Master переписує промпт у полі введення…' }
  })

  on('prompt.submit', ($, e, next) => {
    void update($, original, () => null).catch(() => undefined)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const isBusy = (await read($, status)) === 'busy'
    const before = await read($, original)

    return (
      <Box>
        {isBusy ? (
          <Text dimColor>✨ Prompt Master переписує…</Text>
        ) : (
          <Button key="pm" label="✨ Prompt Master" onPress={() => improve($)} />
        )}
        {before !== null && !isBusy ? (
          <Button
            key="undo"
            label="↩ Повернути оригінал"
            onPress={async () => {
              await $.prompt.fill({ text: before, mode: 'replace' })
              await update($, original, () => null)
            }}
          />
        ) : null}
      </Box>
    )
  })
}
