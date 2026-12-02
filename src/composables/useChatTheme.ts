import { useStorage, useColorMode } from '@vueuse/core'
import { watchEffect } from 'vue'

export const accents = {
  blue: 'Синий', red: 'Красный', orange: 'Оранжевый', amber: 'Янтарный', yellow: 'Жёлтый', lime: 'Лаймовый',
  green: 'Зелёный', emerald: 'Изумрудный', teal: 'Бирюзовый', cyan: 'Циан', sky: 'Небесный', indigo: 'Индиго',
  violet: 'Фиолетовый', purple: 'Пурпурный', fuchsia: 'Фуксия', pink: 'Розовый', rose: 'Малиновый'
}
export const neutrals = {
  zinc: 'Цинк', slate: 'Сланец', gray: 'Серый', neutral: 'Нейтральный', stone: 'Камень',
  taupe: 'Серо-коричневый', mauve: 'Серо-лиловый', mist: 'Туман', olive: 'Оливковый'
}

export const accent = useStorage('chat:accent', 'blue')
export const neutral = useStorage('chat:neutral', 'zinc')

export function applyChatTheme() {
  const mode = useColorMode()
  watchEffect(() => {
    const root = document.documentElement.style
    // Use the native B24 palette until the user chooses a different color.
    if (accent.value === 'blue' || !(accent.value in accents)) root.removeProperty('--ui-color-accent-main-primary')
    else root.setProperty('--ui-color-accent-main-primary', `var(--color-${accent.value}-${mode.value === 'dark' ? 400 : 600})`)
    for (const [name, light, dark] of [
      ['--ui-color-base-1', 800, 100],
      ['--ui-color-base-2', 600, 300],
      ['--ui-color-bg-content-primary', 50, 900]
    ] as const) {
      if (neutral.value === 'zinc' || !(neutral.value in neutrals)) root.removeProperty(name)
      else root.setProperty(name, `var(--color-${neutral.value}-${mode.value === 'dark' ? dark : light})`)
    }
  })
}
