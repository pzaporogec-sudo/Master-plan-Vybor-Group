import { z } from 'zod';
import { agents, g0Labels, assess, type ProjectInput } from '../domain';

export const METHOD = 'affordable-v1';
export const TITLE = 'Доступное жильё · 1.0';
export const PLANS = ['I очередь', 'II А', 'II Б'] as const;
export const modes = ['Только I', 'I + А', 'I + Б'] as const;
export const classes = ['Фикс.', 'Рассрочка', 'Новая цена', 'Резерв'] as const;
export const legal = [
  'Границы определены',
  'Полномочия подтверждены',
  'Доступ подтверждён',
  'Ограничения не исключают продукт',
];
export const surveys = ['Топография', 'Геология', 'Гидрогеология', 'Условия подключения'];
export const landTitles = [
  'Участков по ведомости, шт.',
  'Площадь участков, сот.',
  'Ранее продано, шт.',
  'Продано, сот.',
  'Передано за землю, шт.',
  'Передано, сот.',
  'Прочие исключения, шт.',
  'Исключено, сот.',
  'Вся территория, сот.',
  'Общие зоны и ограничения, сот.',
  'Проезды, сот.',
  'Свободный остаток, сот.',
];
export const rateTitles = [
  'Комиссия с земли, %',
  'Доля оплаченных вводов, %',
  'За общую сеть, ₽ за ввод',
  'За подключение, ₽ за ввод',
];
export const costs = [
  'Покупка земли деньгами',
  'Изыскания и оформление',
  'Основные дороги',
  'Грунтовые проезды',
  'Электричество и ТУ',
  'Распределительные линии',
  'Уличное освещение',
  'Вода и головные сооружения',
  'Уличные водопроводы',
  'Индивидуальные отводы',
  'Ограда и столбы',
  'Въезд, офис и КПП',
  'Камеры и связь',
  'Озеленение и полив',
  'Газ, стоки и водоотведение',
  'Спецработы по территории',
  'Общественные объекты',
  'Содержание за период',
  'Общие непредвиденные',
  'Другие расходы',
];
export const duties = {
  DATA: 'Проверь версии и даты источников, единицы, расхождения и наличие оснований десяти пунктов G0.',
  LEGAL:
    'Проверь права, разрешённое использование, доступ, охранные зоны, культурное наследие и допустимость домов. Укажи стоп-факторы для юриста.',
  GEO: 'Сверь границы и единицы. Проверь ведомость по кодам, площадям, фасадам и глубинам. Проверь по координатам прямые углы, общие тыловые границы, разрывы и пересечения. При нехватке данных отметь, что геометрия не проверена. Исключи двойной учёт.',
  PLAN: 'Приоритет — прямоугольные участки. Внутренние границы прямые, без изгибов и уступов. Боковые стороны параллельны друг другу и перпендикулярны фасаду. Выстраивай общую тыловую линию ряда. Подбирай ширину, глубину и число лотов. Скос допускай только по фиксированному внешнему контуру с обоснованием. Проверь типы домов, пятна застройки, торцевые участки, парковку, въезд, улицы, этапность и доступ к каждому лоту.',
  ENGINEERING:
    'Отдели ширину коридора от покрытия, общие узлы от прироста дорог, электроснабжения и воды. Разделяй новые трассы и замену покрытия на действующих проездах. Сопоставь длины по осям и площадь покрытия без перекрытий. Проверь мощность, ТУ, вводы и полив.',
  ECONOMY:
    'Сверь продавца и передачу землёй, группы цен, скидки, рассрочку, комиссию, возмещения, резервы, затраты и календарь. Оцени доступность участка с домом и содержанием.',
  ECO: 'Проверь пересечения зелёных зон с ограничениями, сток, безопасные связи, общественные места и расходы на уход.',
  AUDIT:
    'Проверь независимость сценариев. Назови номера и причины отклонений от прямоугольной формы, сравни число лотов, площадь, фасады и доступ. Найди неподтверждённые доходы, недостающие работы, повторные резервы, кассовые разрывы и риски до сделки.',
};
export const agentTasks = agents.map(([id, name]) => ({ id, name, task: duties[id] }));
export const directions = agentTasks.map((a) => a.id) as [keyof typeof duties, ...(keyof typeof duties)[]];
export const amount = z.number().finite().min(0).max(1e12).nullable();
const percent = z.number().min(0).max(100).nullable();
const groupSchema = z
  .object({
    name: z.string().trim().max(110),
    kind: z.enum(classes),
    count: z.number().int().min(1).max(1000000).nullable(),
    area: amount,
    price: amount,
    total: amount,
    discount: amount,
  })
  .strict();
const phaseSchema = z
  .object({
    land: z.array(amount).length(12),
    rates: z.tuple([percent, percent, amount, amount]),
    groups: z.array(groupSchema).max(10),
    items: z
      .array(z.object({ qty: amount, rate: amount, reserve: percent, note: z.string().max(200) }).strict())
      .length(costs.length),
  })
  .strict();
export const financeSchema = z
  .object({
    scenario: z.enum(modes),
    sellReserve: z.boolean(),
    target: amount,
    stress: z.number().min(0).max(100),
    change: z.number().min(-1e10).max(1e10),
    phases: z.array(phaseSchema).length(3),
    cash: z.array(z.array(amount).length(4)).max(36),
  })
  .strict();
export const familyTitles = [
  'Цена типового участка, ₽',
  'Дом с обязательными работами, ₽',
  'Отдельные подключения, ₽',
  'Содержание в месяц, ₽',
  'Бюджет семьи на покупку, ₽',
];
export const lengthTitles = ['Основные дороги, м', 'Электроснабжение, м трассы', 'Водопровод, м трассы'];
export const draftSchema = financeSchema.extend({
  basis: z.string().trim().max(600),
  sourceId: z.string().max(100),
  g0: z.array(z.string().trim().max(300)).length(10),
  status: z.array(z.enum(['unknown', 'ok', 'stop'])).length(4),
  surveys: z.array(z.boolean()).length(4),
  family: z.array(amount).length(5),
  lengths: z.array(z.array(amount).length(3)).length(3),
  product: z.string().trim().max(1300),
  engineering: z.string().trim().max(1300),
});
export type Draft = z.infer<typeof draftSchema>;
export type Phase = z.infer<typeof phaseSchema>;
export const emptyGroup = (): Phase['groups'][number] => ({
  name: '',
  kind: 'Фикс.',
  count: null,
  area: null,
  price: null,
  total: null,
  discount: 0,
});
export function blank(): Draft {
  return {
    basis: '',
    sourceId: '',
    g0: g0Labels.map(() => ''),
    status: legal.map(() => 'unknown'),
    surveys: surveys.map(() => false),
    family: familyTitles.map(() => null),
    lengths: PLANS.map(() => lengthTitles.map(() => null)),
    product: '',
    engineering: '',
    scenario: 'Только I',
    sellReserve: false,
    target: null,
    stress: 10,
    change: 0,
    cash: [],
    phases: PLANS.map(() => ({
      land: landTitles.map(() => null),
      rates: [null, null, null, null],
      groups: [],
      items: costs.map(() => ({ qty: 1, rate: null, reserve: 0, note: '' })),
    })),
  };
}
export function readiness(d: Draft) {
  const flags = <T>(keys: string[], pick: (n: number) => boolean) =>
    Object.fromEntries(keys.map((k, n) => [k, pick(n)])) as T;
  const check = assess({
    g0: d.g0.map((source) => ({ confirmed: source.length > 0, source })),
    blockers: flags<ProjectInput['blockers']>(
      ['boundary', 'authority', 'access', 'restriction'],
      (n) => d.status[n] === 'stop'
    ),
    surveys: flags<ProjectInput['surveys']>(
      ['topography', 'geology', 'hydrology', 'utilities'],
      (n) => d.surveys[n]
    ),
  });
  const pending = legal.filter((_, n) => d.status[n] === 'unknown');
  return {
    ...check,
    pending,
    route: check.blocked.length ? 'red' : pending.length ? 'pending' : check.route,
    canRun: check.canRun && !pending.length,
    sla: check.sla && !pending.length,
  };
}
export const sourceFileSchema = z
  .object({
    methodology: z.literal(METHOD),
    name: z.string().max(150),
    edition: z.string().max(200),
    finance: financeSchema,
  })
  .strict();
export type SourceFile = z.infer<typeof sourceFileSchema>;
export const round = (n: number) => Math.round(n * 100) / 100;
export const fmt = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
export const rub = (n: number) => fmt(n) + ' ₽';
