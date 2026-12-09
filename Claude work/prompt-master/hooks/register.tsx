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

const HINT =
  'Prompt Master не бачить поле введення (так буває в хмарних сесіях). Напиши: /prompt-master твій промпт'

async function rewrite($: EngineInterface, raw: string): Promise<string | null> {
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
      return null
    }
    return res.text.trim()
  } finally {
    await update($, status, () => 'idle')
    $.ui.status(undefined)
  }
}

// Кладе покращений текст у поле. Повертає false, якщо поле недоступне.
async function putInBox($: EngineInterface, before: string, better: string): Promise<boolean> {
  const filled = await $.prompt.fill({ text: better, mode: 'replace' })
  if (filled.isFilled) {
    await update($, original, () => before)
    $.ui.toast('✨ Промпт покращено. Перевір і надсилай')
  }
  return filled.isFilled
}

async function improveFromBox($: EngineInterface) {
  if ((await read($, status)) === 'busy') return
  const { text } = await $.prompt.read()
  if (!text.trim()) {
    $.ui.toast(HINT)
    return
  }
  const better = await rewrite($, text.trim())
  if (better && !(await putInBox($, text, better))) {
    $.ui.toast('Prompt Master: не вдалося вставити текст у поле. Скористайся /prompt-master твій промпт')
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-master',
      description: 'Переписати промпт на кращий: /prompt-master твій промпт',
    })
    await update($, status, () => 'idle')
    return next(e)
  })

  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    const raw = e.args.trim()
    if (!raw) {
      void improveFromBox($)
      return { text: 'Prompt Master: пробую взяти текст із поля введення…', isTextDisplayOnly: true }
    }
    const better = await rewrite($, raw)
    if (!better) {
      return { text: 'Prompt Master: не вдалося переписати промпт. Спробуй ще раз.', isTextDisplayOnly: true }
    }
    const isFilled = await putInBox($, raw, better)
    return {
      text: isFilled
        ? `✨ Покращений промпт уже в полі введення. Перевір і надсилай.\n\n${better}`
        : `✨ Покращений промпт (скопіюй і надішли):\n\n${better}`,
      isTextDisplayOnly: true,
    }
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
          <Button key="pm" label="✨ Prompt Master" onPress={() => improveFromBox($)} />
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
