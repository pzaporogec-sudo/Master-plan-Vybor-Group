import {
  PLANS,
  modes,
  landTitles,
  rateTitles,
  costs,
  readiness,
  round,
  rub,
  fmt,
  agentTasks,
  METHOD,
  type Phase,
  type Draft,
} from './profile';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const valid = (x: number) => Number.isFinite(x) && Math.abs(x) < 1e13;
const close = (a: number, b: number) => Math.abs(a - b) < 0.00100001;
const set = (a: (number | null)[]) => a.every((x) => x != null);
export function inspectPhase(p: Phase, change: number) {
  const errors: string[] = [];
  const l = p.land.map((x) => x ?? 0);
  for (let i = 0; i < 8; i += 2) {
    if (!set(p.land.slice(i, i + 2))) errors.push('Заполните количество и площадь. ' + landTitles[i]);
    else if (!Number.isInteger(l[i]) || (l[i] === 0) !== (l[i + 1] === 0))
      errors.push('Количество и площадь не согласованы. ' + landTitles[i]);
  }
  const count = l[0] - l[2] - l[4] - l[6],
    area = l[1] - l[3] - l[5] - l[7];
  if (count <= 0 || area <= 0) errors.push('Проверьте площадь и число лотов после исключений.');
  const gross = p.land.slice(8).some((n) => n !== null);
  if (gross && (!set(p.land.slice(8)) || !close(l[8], l[1] + l[9] + l[10] + l[11])))
    errors.push('Внешняя граница не сходится с участками, общими зонами, улицами и остатком.');
  const registered = sum(p.groups.map((g) => g.count ?? 0)),
    registeredArea = sum(p.groups.map((g) => g.area ?? 0));
  if (!p.groups.length) errors.push('Нет групп продаж.');
  if (count !== registered)
    errors.push('Количество лотов в группах не совпадает с ведомостью до удержания резерва.');
  if (!close(area, registeredArea))
    errors.push('Площадь групп не совпадает с ведомостью до удержания резерва.');
  const names = new Set<string>();
  for (const [index, g] of p.groups.entries()) {
    const label = 'Группа ' + (index + 1) + '. ';
    if (!g.name || !g.count || !g.area) errors.push(label + 'Укажите название, количество и площадь.');
    if (names.has(g.name.toLocaleLowerCase()))
      errors.push(label + 'Повтор названия. Проверьте пересечения групп.');
    names.add(g.name.toLocaleLowerCase());
    if ((g.price === null) === (g.total === null))
      errors.push(label + 'Задайте одну цену за лот или сумму группы.');
    if (g.kind === 'Рассрочка' && g.discount) errors.push(label + 'Скидка не применяется к рассрочке.');
    const net = (g.total ?? (g.price ?? 0) * (g.count ?? 0)) - (g.discount ?? 0) * (g.count ?? 0);
    if (
      net <= 0 ||
      !valid(net) ||
      net + (g.kind === 'Новая цена' || g.kind === 'Резерв' ? change * (g.count ?? 0) : 0) <= 0
    )
      errors.push(label + 'Проверьте цену, изменение и скидку.');
  }
  p.rates.forEach((v, n) => {
    if (v === null || (n === 0 && v >= 100)) errors.push('Уточните условие. ' + rateTitles[n]);
  });
  const missing = costs.filter((_, n) => {
    const a = p.items[n];
    return !a.qty || a.rate === null || a.reserve === null;
  });
  if (missing.length)
    errors.push(
      'Не заполнены статьи (' +
        missing.length +
        '). ' +
        missing.slice(0, 3).join(', ') +
        (missing.length > 3 ? ' и другие.' : '.')
    );
  const spend = sum(p.items.map((a) => (a.qty ?? 0) * (a.rate ?? 0) * (1 + (a.reserve ?? 0) / 100)));
  if (!missing.length && (!valid(spend) || spend <= 0))
    errors.push('Проверьте общий бюджет и единицы измерения.');
  return errors;
}

function one(p: Phase, sell: boolean, change: number) {
  const lots = p.groups.filter((x) => sell || x.kind !== 'Резерв');
  const count = sum(lots.map((g) => g.count!)),
    area = sum(lots.map((g) => g.area!));
  const flexible = sum(lots.map((g) => (g.kind === 'Резерв' || g.kind === 'Новая цена' ? g.count! : 0)));
  const list = sum(lots.map((g) => g.total ?? g.price! * g.count!)) + flexible * change;
  const discount = sum(lots.map((g) => (g.discount ?? 0) * g.count!));
  const land = list - discount;
  const [rate, share, network, tap] = p.rates.map((n) => n!);
  const paid = Math.round((count * share) / 100);
  const water = (network + tap) * paid,
    fee = round((land * rate) / 100);
  const amounts = p.items.map((a) => a.qty! * a.rate! * (1 + a.reserve! / 100));
  const spend = sum(amounts);
  return {
    count,
    area,
    flexible,
    list,
    discount,
    land,
    paid,
    water,
    fee,
    spend,
    roads: sum(amounts.slice(2, 4)),
    power: sum(amounts.slice(4, 7)),
    supply: sum(amounts.slice(7, 10)),
    effect: flexible * (1 - rate / 100),
    income: land + water,
    expenses: spend + fee,
    profit: land + water - spend - fee,
  };
}
type Figures = ReturnType<typeof one>;
function combined(a: Figures, b?: Figures) {
  const r = { ...a };
  if (b) for (const k of Object.keys(r) as (keyof Figures)[]) r[k] += b[k];
  return r;
}
function metrics(r: Figures, d: Draft) {
  const delta = r.roads + r.power + r.supply,
    ratio = d.stress / 100;
  const gap = d.target === null ? null : Math.max(0, d.target - r.profit);
  return {
    ...r,
    margin: (r.profit / r.income) * 100,
    roi: (r.profit / r.expenses) * 100,
    avg: r.land / r.count,
    breakEven: Math.max(0, (((r.spend - r.water) / (r.land - r.fee)) * r.land) / r.count),
    costPerSot: r.expenses / r.area,
    pricePerSot: r.land / r.area,
    gap,
    raise: gap === null ? null : gap === 0 ? 0 : r.effect > 0 ? Math.ceil(gap / r.effect) : null,
    noWater: r.profit - r.water,
    roadsUp: r.profit - r.roads * ratio,
    powerUp: r.profit - r.power * ratio,
    supplyUp: r.profit - r.supply * ratio,
    allUp: r.profit - delta * ratio,
    allDown: r.profit + delta * ratio,
    adverse: r.profit - r.water - delta * ratio,
  };
}
type Summary = ReturnType<typeof metrics>;
function calendar(rows: Draft['cash'], s: Summary) {
  if (!rows.some((row) => row.some((v) => v !== null))) return { status: 'empty', funding: null };
  let running = 0,
    low = 0;
  const actual = [0, 0, 0, 0];
  for (const row of rows) {
    row.forEach((n, j) => {
      actual[j] += n ?? 0;
    });
    running = actual[0] + actual[1] - actual[2] - actual[3];
    low = Math.min(low, running);
  }
  const diff = [s.land, s.water, s.spend, s.fee].map((x, n) => round(actual[n] - x));
  const ok = diff.every((v) => Math.abs(v) <= 0.01);
  return { status: ok ? 'ready' : 'mismatch', funding: ok ? Math.max(0, -low) : null, diff };
}

// Only confirmed local inputs reach this function. Reports produced by a language
// model are never used as numbers, nor can they change the G0 or review state.
export function evaluate(d: Draft, hasSource: boolean) {
  const gate = readiness(d);
  const chosen = modes.indexOf(d.scenario);
  const issues = d.phases.map((p) => inspectPhase(p, d.change));
  function calculate(index: number, sell: boolean) {
    if (!gate.canRun || !hasSource || !d.basis || !d.sourceId || issues[0].length || issues[index].length)
      return null;
    const first = one(d.phases[0], sell, d.change);
    const extra = index ? one(d.phases[index], sell, d.change) : undefined;
    const r = combined(first, extra);
    if (!first.count || extra?.count === 0 || !Object.values(r).every(valid) || r.land <= r.fee) return null;
    const values = metrics(r, d);
    if (!Object.values(values).every((v) => v === null || Number.isFinite(v))) return null;
    return values;
  }
  const comparisons = modes.map((name, n) => ({ name, sell: calculate(n, true), hold: calculate(n, false) }));
  const selected = comparisons[chosen][d.sellReserve ? 'sell' : 'hold'];
  const blockers = [
    ...gate.blocked,
    ...gate.missing.map((v) => 'G0 · ' + v),
    ...gate.pending.map((v) => 'Уточнить · ' + v),
  ];
  if (!hasSource || !d.sourceId) blockers.push('Выберите исходный документ этой территории.');
  if (!d.basis) blockers.push('Нужны версия плана, дата и основание цен.');
  const included = chosen ? [0, chosen] : [0];
  for (const n of included) blockers.push(...issues[n].map((msg) => PLANS[n] + ' · ' + msg));
  if (!selected && !blockers.length)
    blockers.push('Проверьте масштаб сумм и наличие реализуемых лотов в каждой очереди.');
  const warnings: string[] = [];
  for (const n of included) {
    const p = d.phases[n];
    if (p.land[8] === null) warnings.push(PLANS[n] + ' рассчитана по ведомости без сверки общей границы.');
    if (!p.items[17].rate)
      warnings.push(PLANS[n] + ' без отдельных расходов на содержание. Проверьте срок реализации.');
    if (n && p.items[0].rate) warnings.push('Проверьте, не оплачена ли земля второй очереди в первой.');
    if (!p.items[0].rate && n === 0) warnings.push('Уточните основание нулевой денежной цены земли.');
    if (p.items.some((a) => a.reserve && a.note.match(/с резервом|резерв включ[её]н/i)))
      warnings.push('Проверьте, не добавлен ли резерв к смете с резервом.');
  }
  if (!d.product)
    warnings.push('Уточните бюджет семьи, посадку домов, фасады, зелёные зоны и ежемесячный платёж.');
  if (!d.engineering)
    warnings.push('Сверьте длины улиц и сетей, состав общих узлов и достаточность мощностей.');
  if (chosen)
    warnings.push('Расширение условно. Проверьте ограничения и прирост нагрузок до принятия обязательств.');
  const cash = selected ? calendar(d.cash, selected) : null;
  if (cash?.status === 'empty') warnings.push('Без календаря оплат не определена потребность в деньгах.');
  if (cash?.status === 'mismatch')
    warnings.push('Суммы по месяцам не совпадают с выбранным вариантом. Кассовый разрыв пока не определён.');
  if (selected && selected.profit < 0)
    warnings.push(
      'Выбранный вариант убыточен. Пересмотрите цену земли, стоимость работ и реализацию резерва.'
    );
  const reserve = comparisons[chosen];
  if (reserve.sell && reserve.hold && reserve.sell.profit >= 0 && reserve.hold.profit < 0)
    warnings.push(
      'Без продажи резерва земельный проект убыточен. Доход от домов требуется обосновать отдельно.'
    );
  const family = set(d.family.slice(0, 3)) ? sum(d.family.slice(0, 3).map((v) => v!)) : null;
  const familyGap = family === null || d.family[4] === null ? null : family - d.family[4];
  if (familyGap !== null && familyGap > 0)
    warnings.push(
      'Покупка дороже бюджета семьи на ' + rub(familyGap) + '. Проверьте другой формат дома или участка.'
    );
  const lengths = selected
    ? [0, 1, 2].map((n) =>
        included.every((i) => d.lengths[i][n] !== null)
          ? sum(included.map((i) => d.lengths[i][n]!)) / selected.count
          : null
      )
    : [];
  const gross =
    selected && included.every((i) => d.phases[i].land[8] !== null)
      ? sum(included.map((i) => d.phases[i].land[8]!))
      : null;
  const yieldPct = selected && gross ? (100 * selected.area) / gross : null;
  const alternative =
    reserve.sell && reserve.hold && reserve.sell.count > reserve.hold.count
      ? (reserve.sell.profit - reserve.hold.profit) / (reserve.sell.count - reserve.hold.count)
      : null;
  const recommendation = !selected
    ? 'Сначала устраните замечания во вводных.'
    : selected.profit < 0
      ? 'Пересмотрите стоимость земли и затраты до принятия обязательств.'
      : gate.route === 'yellow'
        ? 'Оценка условная. Сначала подтвердите недостающие изыскания и технические условия.'
        : selected.adverse < 0
          ? 'Проверьте сметы и оплату подключений. При совместном ухудшении условий расчёт становится убыточным.'
          : cash?.status !== 'ready'
            ? 'Подтвердите график оплат и максимальную потребность в деньгах.'
            : 'Передайте вариант эксперту для проверки исходных документов, мощностей и принятых цен.';
  const notes = {
    DATA: hasSource
      ? 'Оснований G0 заполнено ' + (10 - gate.missing.length) + ' из 10.'
      : 'Добавьте документ и выберите источник расчёта.',
    LEGAL:
      gate.blocked.join(', ') ||
      gate.pending.join(', ') ||
      'Препятствий по ответам не заявлено. Нужна проверка документов.',
    GEO:
      issues[0].find((v) => /площад|лот|границ/i.test(v)) ??
      (d.phases[0].land[8] === null
        ? 'Нужна сверка внешнего контура.'
        : 'Баланс площадей сходится по введённым данным.'),
    PLAN: d.product
      ? 'Проверьте указанную концепцию по плану и пятнам домов.'
      : 'Нужны типы домов, площади и условия размещения на участках.',
    ENGINEERING: gate.unknown.length
      ? 'Нужны сведения. ' + gate.unknown.join(', ')
      : 'Сверьте подтверждённые условия с нагрузкой по каждой очереди.',
    ECONOMY: selected
      ? 'До процентов и налогов по выбранному варианту ' + rub(selected.profit) + '.'
      : 'Прибыль скрыта до проверки вводных.',
    ECO:
      d.phases[0].land[9] === null
        ? 'Не выделены общие зоны.'
        : 'Общие зоны с ограничениями в I очереди занимают ' +
          fmt(d.phases[0].land[9]) +
          ' сот. Уточните долю зелени.',
    AUDIT: blockers.length
      ? 'Требуют уточнения ' + blockers.length + ' пунктов.'
      : 'Проверки сумм пройдены. Замечаний для проверки специалистом — ' + warnings.length + '.',
  };
  return {
    methodology: METHOD,
    gate,
    blockers,
    warnings,
    comparisons,
    selected,
    cash,
    family: selected ? family : null,
    familyGap: selected ? familyGap : null,
    lengths,
    yieldPct,
    alternative,
    recommendation,
    agents: agentTasks.map((a) => ({ ...a, note: notes[a.id] })),
  };
}
export type Evaluation = ReturnType<typeof evaluate>;
