'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { g0Labels } from '@/lib/domain';
import { slots, type MethodReport } from '@/lib/data-contract';
import {
  TITLE,
  PLANS,
  legal,
  familyTitles,
  lengthTitles,
  surveys,
  rateTitles,
  landTitles,
  modes,
  classes,
  costs,
  emptyGroup,
  fmt,
  rub,
  type Draft,
  type SourceFile,
} from '@/lib/affordable/profile';
import { imported, matches } from '@/lib/affordable/import';
import { evaluate, type Evaluation } from '@/lib/affordable/calculate';
import { Result } from './result';

type Props = {
  id: string;
  name: string;
  role: string;
  revision: number;
  version: number;
  initial: Draft;
  stale: boolean;
  sources: { id: string; name: string; origin: string; template: SourceFile | null }[];
  history: {
    id: string;
    date: string;
    version: number;
    revision: number;
    report: Evaluation | null;
    decision?: string;
    comment?: string;
  }[];
} & Pick<MethodReport, 'assignments' | 'proposals'>;
type NumberValue = number | null;
function Field({
  label,
  value,
  onChange,
  negative = false,
}: {
  label: string;
  value: NumberValue;
  onChange: (v: NumberValue) => void;
  negative?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={negative ? undefined : 0}
        value={value ?? ''}
        placeholder="Не задано"
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.valueAsNumber)}
      />
    </label>
  );
}
const routeLabel = {
  red: 'Стоп-фактор',
  pending: 'Нужны сведения',
  yellow: 'Условный сценарий',
  green: 'Вводные заполнены',
};
const tabs = ['Исходные данные', 'Земля', 'Продажи', 'Смета', 'Календарь', 'Результат'];
export default function Plan(props: Props) {
  const { id, name, role, revision, version, initial, sources, stale, history, assignments, proposals } =
    props;
  const last = history[0],
    editable = role === 'developer',
    expert = role === 'expert';
  const router = useRouter();
  const [d, set] = useState(initial);
  const [dirty, setDirty] = useState(false),
    [busy, wait] = useState(false),
    [message, notify] = useState(''),
    [error, fail] = useState('');
  const [tab, go] = useState(last?.report && !stale ? 5 : 0),
    [phase, choose] = useState(0);
  const [comment, write] = useState(''),
    [confirm, agree] = useState(false);
  const [issueList, expand] = useState(false);
  const top = useRef<HTMLElement>(null);
  const src = sources.find((s) => s.id === d.sourceId);
  const compatible = !!src && (!src.template || matches(name, src.template));
  const check = evaluate(d, compatible);
  const result = !dirty && !stale ? last?.report : null;
  const p = d.phases[phase];
  const reviewable = expert && result && !last.decision;
  const status = check.gate.route as keyof typeof routeLabel;
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  function edit(apply: (next: Draft) => void) {
    if (!editable || busy) return;
    const next = structuredClone(d);
    apply(next);
    set(next);
    setDirty(true);
    agree(false);
    notify('');
    fail('');
  }
  function step(n: number) {
    go(n);
    top.current?.scrollIntoView({ block: 'start' });
  }
  async function post(action: 'save' | 'calculate' | 'review', decision?: string) {
    if (busy) return;
    wait(true);
    notify('');
    fail('');
    try {
      const res = await fetch('/api/territories/' + id + '/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          revision,
          version,
          ...(action === 'review'
            ? { decision, planId: last.id, comment }
            : { inputs: d, ...(action === 'calculate' ? { confirmed: confirm } : {}) }),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw Error(body.error);
      setDirty(false);
      agree(false);
      notify('Сохранено. Обновляю версию…');
      router.refresh();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Ошибка сохранения');
      wait(false);
    }
  }
  function load() {
    if (!src?.template || !matches(name, src.template)) return;
    if (
      (dirty || last) &&
      !window.confirm(
        'Заменить вводные текущего черновика и заново пройти G0? Сохранённые версии останутся в истории.'
      )
    )
      return;
    const doc = imported(src.template, src);
    edit((next) => Object.assign(next, doc));
    choose(0);
    notify('Вводные перенесены. Проверьте комиссии, площади, сметы и отметки G0.');
  }
  return (
    <main className="mp-plan">
      <a href={'/data-ai?territory=' + encodeURIComponent(id)}>← Территория и документы</a>
      <div className="eyebrow">ДЕЛИК / {TITLE.toUpperCase()}</div>
      <h1>{name}</h1>
      <p>
        Документы · редакция {revision} &nbsp; / &nbsp; {version ? 'Версия ' + version : 'Новый расчёт'}{' '}
        {dirty ? '· есть несохранённые изменения' : ''}
      </p>
      {stale && (
        <div className="notice">
          После сохранения добавлены источники. Подтверждения и проверка прежней версии больше не действуют.
          Сверьте перенесённые числа.
        </div>
      )}
      {!sources.length && (
        <p className="notice">
          Вернитесь в документы и загрузите источник этой территории. Можно использовать{' '}
          <a href="/affordable-v1.xlsx" download>
            чистый шаблон Excel
          </a>
          .
        </p>
      )}
      <section className="mp-summary">
        <div>
          <small>Проверка G0</small>
          <h2>{10 - check.gate.missing.length} из 10</h2>
        </div>
        <div>
          <small>Маршрут</small>
          <h3>{routeLabel[status]}</h3>
        </div>
        <div>
          <small>Сохранённый результат</small>
          <h3>{result?.selected ? rub(result.selected.profit) : 'Ожидает расчёта'}</h3>
        </div>
      </section>
      <details className="mp-box">
        <summary>Задачи Делика и 8 направлений</summary>
        <p>
          Местные правила сверяют вводные. Поручения DATA AI из документов появляются после отдельного анализа
          с вашего согласия.
        </p>
        {check.agents.map((a) => (
          <div className="mp-agent" key={a.id}>
            <h3>
              {a.id} · {a.name}
            </h3>
            <p>{a.note}</p>
            <small>{a.task}</small>
            {assignments
              .filter((x) => x.role === a.id)
              .map((x) => (
                <p key={x.role}>
                  <b>По документам</b> · {x.check}
                </p>
              ))}
          </div>
        ))}
      </details>
      <section ref={top} className="mp-box">
        <nav className="mp-tabs" aria-label="Разделы расчёта">
          {tabs.map((v, n) => (
            <button type="button" key={v} aria-pressed={tab === n} onClick={() => step(n)}>
              {v}
            </button>
          ))}
        </nav>
        {tab >= 1 && tab <= 3 && (
          <>
            <label>
              Какая очередь заполняется
              <select value={phase} onChange={(e) => choose(Number(e.target.value))}>
                {PLANS.map((v, n) => (
                  <option key={v} value={n}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {phase
                ? 'Заполняйте только прирост расходов и участков относительно I очереди. Варианты А и Б взаимоисключающие.'
                : 'Общие сооружения оплачиваются один раз. Варианты второй очереди заполняйте при необходимости.'}
            </p>
          </>
        )}
        <fieldset disabled={!editable || busy}>
          {tab === 0 && (
            <>
              <h2>Основание расчёта</h2>
              <label>
                Документ территории
                <select
                  value={d.sourceId}
                  onChange={(e) =>
                    edit((x) => {
                      x.sourceId = e.target.value;
                    })
                  }
                >
                  <option value="">Выберите документ</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {s.origin}
                    </option>
                  ))}
                </select>
              </label>
              {src && (
                <p>
                  {src.origin} ·{' '}
                  <a href={'/api/territories/' + id + '/sources?source=' + src.id} download>
                    Скачать источник
                  </a>
                </p>
              )}
              {src?.template &&
                (matches(name, src.template) ? (
                  <button className="button secondary" onClick={load}>
                    Перенести вводные из этого Excel
                  </button>
                ) : (
                  <p className="error">
                    Название в ячейке C5 отличается от территории. Проверьте книгу и загрузите исправленную
                    версию. Перенос чисел заблокирован.
                  </p>
                ))}
              <label>
                Версия плана, дата и основания цен
                <textarea
                  maxLength={600}
                  value={d.basis}
                  onChange={(e) => edit((x) => (x.basis = e.target.value))}
                />
              </label>
              {!!proposals.length && (
                <details>
                  <summary>Предложения DATA AI · проверить вручную</summary>
                  <p>
                    Сначала проверьте единицы, состав сметы и цитату. Значения попадут в I очередь только
                    после вашего выбора.
                  </p>
                  {proposals.map((q) => {
                    const e = q.evidence[0],
                      n = slots.indexOf(q.field),
                      source = sources.find((a) => a.id === e.sourceId);
                    return (
                      <article className="mp-agent" key={q.field}>
                        <b>
                          {q.field} · {fmt(q.value)}
                        </b>
                        <p>«{e.quote}»</p>
                        <p>
                          {source?.name} · {e.location}
                        </p>
                        <button
                          className="button secondary"
                          disabled={!source}
                          onClick={() => {
                            if (
                              !window.confirm(
                                'Записать проверенное значение в I очередь? Для сметы будет заменена вся строка с резервом.'
                              )
                            )
                              return;
                            edit((x) => {
                              const a = x.phases[0];
                              if (n < 12) a.land[n] = q.value;
                              else if (n < 16) a.rates[n - 12] = q.value;
                              else
                                a.items[n - 16] = {
                                  qty: 1,
                                  rate: q.value,
                                  reserve: 0,
                                  note: (source?.name + ' · ' + e.location).slice(0, 200),
                                };
                            });
                          }}
                        >
                          Проверено, внести в I очередь
                        </button>
                      </article>
                    );
                  })}
                </details>
              )}
              <h2>Входная проверка G0</h2>
              <p>
                В каждой строке укажите подтверждение, документ или пункт задания. Пустая строка означает, что
                подтверждения нет.
              </p>
              <div className="mp-grid">
                {g0Labels.map((s, n) => (
                  <label key={s}>
                    {n + 1}. {s}
                    <input
                      maxLength={300}
                      value={d.g0[n]}
                      placeholder="Основание"
                      onChange={(e) => edit((x) => (x.g0[n] = e.target.value))}
                    />
                  </label>
                ))}
              </div>
              <h3>Право и доступ</h3>
              <div className="mp-grid">
                {legal.map((s, n) => (
                  <label key={s}>
                    {s}
                    <select
                      value={d.status[n]}
                      onChange={(e) => edit((x) => (x.status[n] = e.target.value as Draft['status'][number]))}
                    >
                      <option value="unknown">Нужно проверить</option>
                      <option value="ok">Да, подтверждено</option>
                      <option value="stop">Нет, стоп-фактор</option>
                    </select>
                  </label>
                ))}
              </div>
              <h3>Подтверждённые изыскания</h3>
              <div className="mp-grid">
                {surveys.map((s, n) => (
                  <label className="mp-agree" key={s}>
                    <input
                      type="checkbox"
                      checked={d.surveys[n]}
                      onChange={(e) => edit((x) => (x.surveys[n] = e.target.checked))}
                    />
                    {s}
                  </label>
                ))}
              </div>
              <p>При неполных изысканиях доступна только условная оценка без обещания срока.</p>
              <label>
                Формат посёлка и доступность для семьи
                <textarea
                  value={d.product}
                  maxLength={1300}
                  placeholder="Бюджет семьи, типы домов, фасады, зелёные зоны, содержание"
                  onChange={(e) => edit((x) => (x.product = e.target.value))}
                />
              </label>
              <details>
                <summary>Во сколько обойдётся дом семье</summary>
                <p>
                  Заполняется при наличии цен. Эти сведения не меняют выручку от земли. Не включайте одни и те
                  же работы в несколько цен.
                </p>
                <div className="mp-grid">
                  {familyTitles.map((label, n) => (
                    <Field
                      key={label}
                      label={label}
                      value={d.family[n]}
                      onChange={(v) => edit((x) => (x.family[n] = v))}
                    />
                  ))}
                </div>
              </details>
              <label>
                Инженерные основания
                <textarea
                  value={d.engineering}
                  maxLength={1300}
                  placeholder="Трассы, покрытие, мощность, объёмы и технические условия"
                  onChange={(e) => edit((x) => (x.engineering = e.target.value))}
                />
              </label>
            </>
          )}
          {tab === 1 && (
            <>
              <h2>Участки и исключения</h2>
              <p>
                Укажите все пронумерованные участки до исключений. Если исключений нет, поставьте нули. Резерв
                под дома укажите в продажах.
              </p>
              <div className="mp-grid">
                {landTitles.map((label, n) => (
                  <div key={label} className={n === 8 ? 'mp-break' : ''}>
                    {n === 8 && (
                      <>
                        <h3>Сверка всего массива</h3>
                        <p>
                          Дополнительно. Заполните все четыре поля или оставьте их пустыми. Не учитывайте
                          пересечения дважды.
                        </p>
                      </>
                    )}
                    <Field
                      label={label}
                      value={p.land[n]}
                      onChange={(v) => edit((x) => (x.phases[phase].land[n] = v))}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 2 && (
            <>
              <h2>Группы продаж</h2>
              <p>
                Суммируйте площади по контурам до округления. Для группы задайте цену одного лота или полную
                сумму до скидок. Первоначальный взнос указывайте только в календаре.
              </p>
              {p.groups.map((g, n) => (
                <fieldset className="mp-group" key={n}>
                  <legend>Группа {n + 1}</legend>
                  <div className="mp-grid">
                    <label>
                      Название
                      <input
                        value={g.name}
                        maxLength={110}
                        onChange={(e) => edit((x) => (x.phases[phase].groups[n].name = e.target.value))}
                      />
                    </label>
                    <label>
                      Условия
                      <select
                        value={g.kind}
                        onChange={(e) =>
                          edit((x) => {
                            const q = x.phases[phase].groups[n];
                            q.kind = e.target.value as typeof q.kind;
                            if (q.kind === 'Рассрочка') q.discount = 0;
                          })
                        }
                      >
                        {classes.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    {(['count', 'area', 'price', 'total', 'discount'] as const).map((field, a) =>
                      field === 'discount' && g.kind === 'Рассрочка' ? null : (
                        <Field
                          key={field}
                          label={
                            [
                              'Количество, шт.',
                              'Общая площадь, сот.',
                              'Цена одного лота, ₽',
                              'Вся группа, ₽',
                              'Скидка на лот, ₽',
                            ][a]
                          }
                          value={g[field]}
                          onChange={(v) => edit((x) => (x.phases[phase].groups[n][field] = v))}
                        />
                      )
                    )}
                  </div>
                  <button
                    className="mp-link"
                    onClick={() => {
                      if (window.confirm('Убрать группу из черновика?'))
                        edit((x) => x.phases[phase].groups.splice(n, 1));
                    }}
                  >
                    Убрать группу
                  </button>
                </fieldset>
              ))}
              <button
                className="button secondary"
                disabled={p.groups.length >= 10}
                onClick={() => edit((x) => x.phases[phase].groups.push(emptyGroup()))}
              >
                Добавить группу
              </button>
              <h3>Комиссия и оплата подключений</h3>
              <div className="mp-grid">
                {rateTitles.map((s, n) => (
                  <Field
                    key={s}
                    label={s}
                    value={p.rates[n]}
                    onChange={(v) => edit((x) => (x.phases[phase].rates[n] = v))}
                  />
                ))}
              </div>
              <p>Комиссия применяется к цене земли после скидок. Для отключения возмещения введите нули.</p>
            </>
          )}
          {tab === 3 && (
            <>
              <details>
                <summary>Протяжённость для сравнения планировок</summary>
                <p>
                  Укажите измеренные метры без двойного учёта общих участков трасс. Стоимость задаётся в смете
                  ниже.
                </p>
                <div className="mp-grid">
                  {lengthTitles.map((label, n) => (
                    <Field
                      key={label}
                      label={label}
                      value={d.lengths[phase][n]}
                      onChange={(v) => edit((x) => (x.lengths[phase][n] = v))}
                    />
                  ))}
                </div>
              </details>
              <h2>
                Затраты · {p.items.filter((a) => a.rate !== null).length} из {costs.length}
              </h2>
              <p>
                Для полной сметы укажите количество 1 и общую цену в рублях. Если резерв уже включён, оставьте
                0%. Для неприменимой статьи введите цену 0. Пропущенная цена блокирует расчёт.
              </p>
              {p.items.map((item, n) => (
                <div key={n} className="mp-cost">
                  <strong>{costs[n]}</strong>
                  {(['qty', 'rate', 'reserve'] as const).map((field, a) => (
                    <Field
                      key={field}
                      label={[n === 17 ? 'Месяцы' : 'Количество', 'Цена, ₽', 'Резерв, %'][a]}
                      value={item[field]}
                      onChange={(v) => edit((x) => (x.phases[phase].items[n][field] = v))}
                    />
                  ))}
                  <label>
                    Основание
                    <input
                      value={item.note}
                      maxLength={200}
                      onChange={(e) => edit((x) => (x.phases[phase].items[n].note = e.target.value))}
                    />
                  </label>
                </div>
              ))}
            </>
          )}
          {tab === 4 && (
            <>
              <h2>Платежи по месяцам</h2>
              <p>
                Можно заполнить позже. Учитывайте взносы и рассрочки по датам оплаты. Затраты включают землю,
                работы, содержание и резервы. Суммы сверяются с выбранным вариантом.
              </p>
              {d.cash.map((row, n) => (
                <div className="mp-cost" key={n}>
                  <b>Месяц {n + 1}</b>
                  {row.map((v, a) => (
                    <Field
                      key={a}
                      label={['За землю, ₽', 'За воду, ₽', 'Затраты, ₽', 'Агентские, ₽'][a]}
                      value={v}
                      onChange={(v) => edit((x) => (x.cash[n][a] = v))}
                    />
                  ))}
                </div>
              ))}
              <button
                className="button secondary"
                disabled={d.cash.length >= 36}
                onClick={() => edit((x) => x.cash.push([null, null, null, null]))}
              >
                Добавить месяц
              </button>
              {!!d.cash.length && (
                <button
                  className="mp-link"
                  onClick={() => {
                    if (window.confirm('Удалить последний месяц?')) edit((x) => x.cash.pop());
                  }}
                >
                  Убрать последний месяц
                </button>
              )}
            </>
          )}
          {tab === 5 && (
            <>
              <h2>Сценарий девелопера</h2>
              <div className="mp-grid">
                <label>
                  Очереди
                  <select
                    value={d.scenario}
                    onChange={(e) => edit((x) => (x.scenario = e.target.value as Draft['scenario']))}
                  >
                    {modes.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Резерв под дома
                  <select
                    value={d.sellReserve ? 'yes' : 'no'}
                    onChange={(e) => edit((x) => (x.sellReserve = e.target.value === 'yes'))}
                  >
                    <option value="no">Оставить</option>
                    <option value="yes">Продать землю</option>
                  </select>
                </label>
                <Field
                  label="Цель по прибыли, ₽"
                  value={d.target}
                  onChange={(v) => edit((x) => (x.target = v))}
                />
                <Field
                  label="Проверка отклонения затрат, %"
                  value={d.stress}
                  onChange={(v) => edit((x) => (x.stress = v ?? 0))}
                />
                <Field
                  label="Изменение цены лота, ₽"
                  negative
                  value={d.change}
                  onChange={(v) => edit((x) => (x.change = v ?? 0))}
                />
              </div>
              <p>
                Меняются только группы «Новая цена» и реализуемый резерв. Фиксированные цены и рассрочка
                сохраняются.
              </p>
            </>
          )}
        </fieldset>
        {tab === 5 && result && <Result report={result} data={d} />}
        {(tab === 5 || check.gate.blocked.length > 0) && !!check.blockers.length && (
          <div className="notice">
            <b>До расчёта проверьте</b>
            <ul>
              {check.blockers.slice(0, issueList ? undefined : 4).map((a, n) => (
                <li key={n}>{a}</li>
              ))}
            </ul>
            {check.blockers.length > 4 && (
              <button className="mp-link" onClick={() => expand(!issueList)}>
                {issueList ? 'Свернуть' : 'Все замечания (' + check.blockers.length + ')'}
              </button>
            )}
          </div>
        )}
        {tab === 5 && editable && check.selected && !result && (
          <label className="mp-agree">
            <input type="checkbox" checked={confirm} onChange={(e) => agree(e.target.checked)} />
            Проверил источники, единицы, цены и объёмы. Согласен рассчитать эту версию локально.
          </label>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <div className="mp-footer">
          {editable && (
            <button
              className="button secondary"
              disabled={busy || !dirty || !!(src?.template && !compatible)}
              onClick={() => post('save')}
            >
              Сохранить черновик
            </button>
          )}
          {tab < 5 ? (
            <button className="button" onClick={() => step(tab + 1)}>
              Далее · {tabs[tab + 1]}
            </button>
          ) : (
            editable &&
            !result && (
              <button
                className="button"
                disabled={busy || !check.selected || !confirm}
                onClick={() => post('calculate')}
              >
                Рассчитать и сохранить
              </button>
            )
          )}
        </div>
        {tab === 5 && reviewable && (
          <div className="mp-agent">
            <h3>Независимая проверка</h3>
            <label>
              Комментарий эксперта
              <textarea maxLength={1000} value={comment} onChange={(e) => write(e.target.value)} />
            </label>
            <div className="mp-footer">
              <button
                className="button secondary"
                disabled={busy || comment.trim().length < 5}
                onClick={() => post('review', 'returned')}
              >
                Вернуть на доработку
              </button>
              <button
                className="button"
                disabled={busy || comment.trim().length < 5}
                onClick={() => post('review', 'accepted')}
              >
                Проверка пройдена
              </button>
            </div>
          </div>
        )}
      </section>
      {history.length > 0 && (
        <section className="mp-box">
          <h2>Последние версии</h2>
          {history.map((h, n) => (
            <div key={h.id} className="mp-agent">
              <b>
                № {h.version} · документы {h.revision} ·{' '}
                {h.report?.selected ? rub(h.report.selected.profit) : 'Черновик'}
              </b>
              <p>
                {new Date(h.date).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })} МСК ·{' '}
                {n > 0 || stale ? 'архив · ' : ''}
                {h.decision === 'accepted'
                  ? 'эксперт проверил'
                  : h.decision === 'returned'
                    ? 'возвращено на доработку'
                    : h.report
                      ? 'без проверки'
                      : 'без расчёта'}
              </p>
              {h.comment && <p>{h.comment}</p>}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
