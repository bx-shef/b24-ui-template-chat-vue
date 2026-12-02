// The guide is a local decision aid. It uses only the current conversation.
const topics = [
  {
    id: 'move',
    keywords: /перен[еёо]с|перенести|пропущ|пропуст|друго[йе] (день|время)|не (смогу|сможет|успе)/i,
    reply:
      'Запишите прежнее время занятия и предложите новое окно. Подтвердите перенос с учеником, затем передайте изменение преподавателю.',
    ask: 'На какой день назначено прежнее занятие?',
    schedule: true
  },
  {
    id: 'trial',
    keywords: /пробн|впервые|записа|перв[ыо][йе] (урок|занят)|запиш/i,
    reply:
      'Согласуйте уровень и цель пробного занятия. Предложите подходящее окно и попросите преподавателя подтвердить его.',
    ask: 'Какой предмет и какой день удобны для знакомства?',
    schedule: true
  },
  {
    id: 'group',
    keywords: /групп|подобра|подбор|английск|немецк|математ|французск|испанск|программи|робототех/i,
    reply:
      'Для подбора группы уточните возраст, предмет и уровень. Сопоставьте пожелания с расписанием, затем предложите знакомство с преподавателем.',
    ask: 'Какой уровень у ученика и когда он может заниматься?',
    schedule: true
  },
  {
    id: 'payment',
    keywords: /оплат|стоимост|цен[ауые]|сколько стоит|абонемент|возврат|вернуть деньги|сч[её]т/i,
    reply:
      'Для расчёта запросите у администратора стоимость выбранного курса, количество занятий и правила перерасчёта. Стоимость здесь не задана.',
    ask: 'Для какого курса и периода нужен расчёт?',
    schedule: false
  },
  {
    id: 'materials',
    keywords: /домашн|материал|учебник|задани|упражнен/i,
    reply:
      'Уточните тему последнего занятия и попросите преподавателя прикрепить задание с примером выполнения в карточку группы.',
    ask: 'По какой теме нужны материалы?',
    schedule: false
  }
]
export function educationReply(prompts: string[]) {
  const current = prompts.at(-1) ?? ''
  const newestFirst = [...prompts].reverse()
  const topic = newestFirst
    .map((prompt) => topics.find((item) => item.keywords.test(prompt)))
    .find(Boolean)
  const recent = (pattern: RegExp) =>
    newestFirst.map((prompt) => prompt.match(pattern)?.[0]).find(Boolean)
  const facts = [
    recent(/(?:английск|немецк|французск|испанск|математ|программи|робототех)[а-яё]*/i),
    recent(/\d{1,2}\s*(?:лет|года?)(?![а-яё])/i),
    recent(/(?:[ABC][12]|начинающ[а-яё]*|с нуля|средн[а-яё]* уровень)/i),
    recent(
      /(?:понедельник|вторник|сред[уае]|четверг|пятниц[уае]|суббот[уае]|воскресень[ея])(?:\s+(?:в|после|до)\s+\d{1,2}(?::\d\d)?)?/i
    ),
    recent(/(?:в|после|до)\s+\d{1,2}:\d{2}/i),
    recent(/(?:вечером|после школы|после работы|утром|дн[её]м)/i)
  ].filter(Boolean)
  const context = facts.length ? '\n\nУсловия ученика: ' + facts.join(' · ') + '.' : ''
  if (!topic)
    return {
      text:
        'Обращение для методиста: «' +
        current +
        '».\n\nВ локальной базе нет регламента для этого вопроса. Сохраните обращение для администратора и уточните, относится ли оно к записи, переносу, оплате или учебным материалам.' +
        context,
      schedule: false
    }
  return { text: topic.reply + context + '\n\n' + topic.ask, schedule: topic.schedule }
}

// The deployed template stays local unless its operator configures a same-origin AI endpoint.
export function getProviderPath(configured: unknown) {
  if (typeof configured !== 'string' || !configured.startsWith('/')) return
  try {
    const url = new URL(configured, location.origin)
    if (url.origin === location.origin && !url.search && !url.hash) return url.href
  } catch {
    return undefined
  }
}
