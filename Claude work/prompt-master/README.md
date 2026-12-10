# Prompt Master — плагін для Claude

У плагіні дві частини:
- **скіл** `prompt-master` працює всюди: у чаті claude.ai, Cowork і Claude Code. Пишеш `/prompt-master твій промпт` або «покращ промпт: …», і Claude повертає покращену версію.
- **кнопка** ✨ Prompt Master над полем введення є тільки в Claude Code.

Над полем введення з'являється кнопка **✨ Prompt Master**. Пишеш сирий промпт, тиснеш кнопку, і мод переписує його на кращий прямо в полі: з чіткою метою, контекстом, обмеженнями й критеріями готовності. Мову, деталі й намір він не змінює. Перевіряєш текст і надсилаєш сам.

- **↩ Повернути оригінал** повертає твій початковий текст.
- У хмарних сесіях кнопка не бачить поле введення. Там пиши `/prompt-master твій промпт`.
- Переписує модель Sonnet через твій акаунт Claude: окремі ключі чи оплата не потрібні.

## Встановлення (один раз, для всіх проєктів на ПК)

У Claude Code в терміналі введи:

```
/plugin install prompt-master --marketplace EduardHrebeniuk/prompt-master
```

На питання `Add marketplace?` відповідай `y`, потім обери scope **user** (Enter).

Або з командного рядка:

```bash
claude plugin install prompt-master --marketplace EduardHrebeniuk/prompt-master
```

У десктопному застосунку, де `/plugin` не працює: натисни **+** біля поля введення → **Plugins** → **Add marketplace** → `EduardHrebeniuk/prompt-master` → **Add plugin**.

Репозиторій приватний, тож на комп'ютері має бути вхід у GitHub для git (SSH-ключ або `gh auth login`, потім `gh auth setup-git`).

## Хмарні сесії (claude.ai/code)

Додай у файл `.claude/settings.json` репозиторію проєкту:

```json
{
  "extraKnownMarketplaces": {
    "prompt-master": { "source": { "source": "github", "repo": "EduardHrebeniuk/prompt-master" } }
  },
  "enabledPlugins": { "prompt-master@prompt-master": true }
}
```

## Тільки скіл (claude.ai: Налаштування → Можливості → Skills)

Завантаж архів `prompt-master-skill.zip` (папка `skills/prompt-master`).
