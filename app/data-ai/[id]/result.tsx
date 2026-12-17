import { fmt, rub, type Draft } from '@/lib/affordable/profile';
import type { Evaluation } from '@/lib/affordable/calculate';

export function Result({ report, data }: { report: Evaluation; data: Draft }) {
  const s = report.selected;
  if (!s) return null;
  const r = (v: number | undefined) => (v === undefined ? 'Нет расчёта' : rub(v));
  return (
    <section className="mp-result">
      <div className="mp-kpis">
        <div>
          <small>Поступления</small>
          <strong>{rub(s.income)}</strong>
        </div>
        <div>
          <small>Все расходы</small>
          <strong>{rub(s.expenses)}</strong>
        </div>
        <div className={s.profit < 0 ? 'negative' : ''}>
          <small>Прибыль до процентов и налогов</small>
          <strong>{rub(s.profit)}</strong>
        </div>
      </div>
      <p>
        {data.scenario} · {s.count} участков на {fmt(s.area)} сот. ·{' '}
        {data.sellReserve ? 'резерв в продажах' : 'резерв остаётся'}
      </p>
      <p>
        Маржа по поступлениям <b>{fmt(s.margin)}%</b>. Прибыль к расходам <b>{fmt(s.roi)}%</b>. Земля без
        строительной прибыли от домов.
      </p>
      <p className="notice">
        <b>Рекомендация Делика. </b>
        {report.recommendation}
      </p>
      {report.family !== null && (
        <p>
          Типовая покупка для семьи <b>{rub(report.family)}</b>.{' '}
          {data.family[3] !== null ? 'Содержание в месяц ' + rub(data.family[3]) + '. ' : ''}
          {report.familyGap !== null && report.familyGap <= 0
            ? 'Остаток бюджета семьи ' + rub(-report.familyGap) + '.'
            : ''}
        </p>
      )}
      {report.yieldPct !== null && (
        <p>Под продажу отведено {fmt(report.yieldPct)}% площади выбранной территории.</p>
      )}
      {report.lengths.some((n) => n !== null) && (
        <p>
          На реализуемый участок приходится{' '}
          {report.lengths
            .map((v, n) => (v === null ? null : fmt(v) + ' м ' + ['дорог', 'электросетей', 'водопровода'][n]))
            .filter(Boolean)
            .join(', ')}
          .
        </p>
      )}
      <h3>Сравнение сценариев</h3>
      <div className="mp-rows">
        <div className="mp-row">
          <b>Состав</b>
          <b>Продать резерв</b>
          <b>Оставить резерв</b>
        </div>
        {report.comparisons.map((p) => (
          <div key={p.name} className={'mp-row ' + (p.name === data.scenario ? 'chosen' : '')}>
            <b>{p.name}</b>
            {[p.sell, p.hold].map((v, n) => (
              <span key={n}>
                {v ? (
                  <>
                    {v.count} шт.
                    <br />
                    <b>{r(v.profit)}</b>
                  </>
                ) : (
                  'Нет расчёта'
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
      {report.alternative !== null && (
        <p>
          Чтобы сохранить прибыль при удержании резерва, каждый занятый под дом участок должен в среднем
          принести <b>{rub(report.alternative)}</b> после дополнительных затрат.
        </p>
      )}
      <p>
        А и Б — альтернативы одной второй очереди. До подтверждения ограничений ориентируйтесь на первую
        очередь.
      </p>
      <details open>
        <summary>Из чего получилась прибыль</summary>
        <dl>
          {Object.entries({
            'Прайс до скидок': s.list,
            Скидки: s.discount,
            'Земля после скидок': s.land,
            ['Вода · оплачено вводов ' + s.paid]: s.water,
            'Затраты до агентских': s.spend,
            Комиссия: s.fee,
            'Средняя цена продажи участка': s.avg,
            'Цена безубыточности на участок': s.breakEven,
            'Доход от земли на сотку': s.pricePerSot,
            'Расходы на сотку': s.costPerSot,
          }).map(([key, v]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{rub(v)}</dd>
            </div>
          ))}
        </dl>
        {s.gap !== null && (
          <p>
            {s.gap > 0
              ? 'До цели не хватает ' +
                rub(s.gap) +
                '. ' +
                (s.raise !== null
                  ? 'Прибавка на каждый из ' +
                    s.flexible +
                    ' лотов с изменяемой ценой — ' +
                    rub(s.raise) +
                    '.'
                  : 'Нет лотов с изменяемой ценой.')
              : 'Цель достигнута в расчёте.'}
          </p>
        )}
      </details>
      <details open>
        <summary>Как меняется прибыль при отклонении на {fmt(data.stress)}%</summary>
        <dl>
          {Object.entries({
            'Дороги дороже': s.roadsUp,
            'Электроснабжение дороже': s.powerUp,
            'Водоснабжение дороже': s.supplyUp,
            'Все три статьи дороже': s.allUp,
            'Все три статьи дешевле': s.allDown,
            'Без возмещения за воду': s.noWater,
            'Все три дороже и без возмещения': s.adverse,
          }).map(([key, v]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{rub(v)}</dd>
            </div>
          ))}
        </dl>
      </details>
      {report.cash?.funding != null ? (
        <p className="notice">
          Максимальный дефицит на конец месяца <b>{rub(report.cash.funding)}</b>. Проверьте платежи внутри
          месяца.
        </p>
      ) : null}
      {report.cash?.status === 'mismatch' && (
        <p className="error">
          Разница календаря с итогом.{' '}
          {report.cash.diff
            ?.map((v, n) => ['Земля', 'Вода', 'Затраты', 'Комиссия'][n] + ' ' + rub(v))
            .join(' · ')}
        </p>
      )}
      <h3>Что проверить перед решением</h3>
      <ul>
        {report.warnings.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  );
}
