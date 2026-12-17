'use client';
import { METHOD, TITLE } from '@/lib/affordable/profile';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DataReport, Segment } from '@/lib/data-contract';
type Source = {
  id: string;
  name: string;
  origin: string;
  sha256: string;
  segments: string;
  uploadedAt: string;
};
type Analysis = {
  id: string;
  revision: number;
  status: string;
  sourceIds: string;
  result: string | null;
  error: string | null;
  model: string;
  cleanup: string;
  createdAt: string;
};
type Territory = {
  id: string;
  methodology: string | null;
  plans: { version: number; revision: number }[];
  name: string;
  revision: number;
  sources: Source[];
  analyses: Analysis[];
};
export default function DataWorkspace({
  initialId,
  territories,
  canEdit,
  configured,
}: {
  initialId?: string;
  territories: Territory[];
  canEdit: boolean;
  configured: boolean;
}) {
  const router = useRouter();
  const [id, setId] = useState(initialId ?? territories[0]?.id ?? '');
  const [method, setMethod] = useState(METHOD);
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const t = territories.find((t) => t.id === id) ?? territories[0];
  async function send(url: string, data: unknown | FormData) {
    const form = data instanceof FormData;
    const r = await fetch(url, {
      method: 'POST',
      headers: form ? undefined : { 'Content-Type': 'application/json' },
      body: form ? data : JSON.stringify(data),
    });
    const j = await r.json();
    if (!r.ok) throw Error(j.error || 'Не удалось выполнить действие');
    return j;
  }
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка запроса');
    } finally {
      setBusy(false);
    }
  }
  function change(id: string) {
    setId(id);
    setSelected([]);
    setConsent(false);
    setFile(null);
    setOrigin('');
    setError('');
    setMessage('');
  }
  function citation(e: { sourceId: string; location: string; quote: string }, i: number) {
    return (
      <blockquote key={i}>
        <p>«{e.quote}»</p>
        <small>
          {t.sources.find((s) => s.id === e.sourceId)?.name} · {e.location}
        </small>
      </blockquote>
    );
  }
  return (
    <main className="data-workspace">
      <a href="/">← Кабинет и учебные схемы</a>
      <div className="eyebrow">МОЙ ИЖС / ВАШ ВЫБОР</div>
      <h1>AI Мастер-план Эксперт VG</h1>
      <p className="lead">Делик · Исходные данные и расчёт территории</p>
      <div className="notice">
        Локальный пилот на вашем компьютере. Загруженные документы отделены от учебных схем и цен. AI
        составляет черновик; подлинность документов, право и инженерную реализуемость проверяют специалисты.
        Все локальные роли имеют доступ к материалам.
      </div>
      <p role="status">
        {configured
          ? 'Ключ настроен локально. Доступ к Agents API проверяется при запуске.'
          : 'Локальный расчёт и загрузка доступны. Для разбора текстов через OpenAI подключите ключ.'}
      </p>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="success">
          {message}
        </div>
      )}
      {busy && (
        <p role="status">
          Выполняется операция… AI-анализ может занять до трёх минут. Не отправляйте запрос повторно.
        </p>
      )}
      {canEdit && (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              const r = await send('/api/territories', { name, methodology: method || null });
              change(r.id);
              setName('');
              setMessage('Территория создана без учебных данных');
            });
          }}
        >
          <h2>Новая территория</h2>
          <label>
            Название территории
            <input
              required
              minLength={3}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Название вашего объекта"
            />
          </label>
          <label>
            Методика расчёта
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value={METHOD}>{TITLE}</option>
              <option value="">Только документы · другой класс жилья</option>
            </select>
          </label>
          <p>
            Для нового посёлка задайте свои границы, цены и сметы. Для «комфорт» и «комфорт плюс» потребуется
            отдельная методика.
          </p>
          <button className="button" disabled={busy}>
            Создать территорию
          </button>
        </form>
      )}
      {!!territories.length && (
        <label>
          Рабочая территория
          <select value={t.id} disabled={busy} onChange={(e) => change(e.target.value)}>
            {territories.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {t && (
        <>
          <h2>
            {t.name} · редакция {t.revision}
          </h2>
          {t.methodology === METHOD && (
            <section className="panel method-entry">
              <div className="eyebrow">ДЕЛИК / МЕТОДИКА</div>
              <h2>{TITLE}</h2>
              <p>
                {t.plans[0]?.revision !== undefined && t.plans[0].revision !== t.revision
                  ? 'Источники изменились. Подтвердите вводные и выполните новый расчёт.'
                  : t.plans.length
                    ? 'Последняя версия расчёта № ' + t.plans[0].version + '.'
                    : 'Загрузите исходный документ и заполните данные в приложении или возьмите Excel-шаблон. Введите такое же название территории в ячейке C5.'}
              </p>
              <div className="actions">
                <a className="button" href={'/data-ai/' + t.id}>
                  Открыть расчёт Делика
                </a>{' '}
                <a className="button secondary" href="/affordable-v1.xlsx" download="Новый посёлок 1.0.xlsx">
                  Скачать шаблон Excel
                </a>
              </div>
            </section>
          )}
          {canEdit && (
            <form
              key={t.id + t.revision}
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  if (!file) return;
                  const form = new FormData();
                  form.set('file', file);
                  form.set('origin', origin);
                  const saved = await send(`/api/territories/${t.id}/sources`, form);
                  setConsent(false);
                  setFile(null);
                  setOrigin('');
                  setMessage(
                    saved.applied
                      ? 'Делик перенёс данные из Excel в черновик. Откройте расчёт и проверьте основания.'
                      : saved.workbook && t.methodology === METHOD
                        ? 'Excel сохранён. Проверьте название и выберите нужную книгу в расчёте. Прежние данные сохранены.'
                        : 'Документ сохранён локально. В OpenAI он ещё не отправлен.'
                  );
                });
              }}
            >
              <h2>Загрузить исходный документ</h2>
              <p>
                PDF с текстом, DOCX, TXT, MD, CSV, JSON или GeoJSON. Также поддерживается заполненный шаблон
                XLSX 1.0. До 5 МБ, 100 страниц PDF и 100 000 символов. До 20 документов на территорию. OCR и
                обработка CAD пока не поддерживаются.
              </p>
              <label>
                Файл
                <input
                  type="file"
                  required
                  accept=".pdf,.docx,.txt,.md,.csv,.json,.geojson,.xlsx"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setConsent(false);
                  }}
                />
              </label>
              <label>
                Откуда получен документ, дата и версия
                <input
                  required
                  minLength={3}
                  maxLength={500}
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Например: собственник, 26.11.2026, версия 1"
                />
              </label>
              <button className="button" disabled={busy || !file}>
                Сохранить документ локально
              </button>
            </form>
          )}
          <section className="panel">
            <h2>Источники · {t.sources.length}</h2>
            <p>
              Перед отправкой откройте извлечённый текст. Отметьте только материалы, которые разрешено
              передать OpenAI для анализа.
            </p>
            {!t.sources.length && (
              <p>
                Документов пока нет. Начните с описания территории, границ и доступных правоустанавливающих
                материалов.
              </p>
            )}
            {t.sources.map((s) => (
              <article key={s.id} className="source-card">
                <label className="source-choice">
                  <input
                    type="checkbox"
                    disabled={busy || !canEdit}
                    checked={selected.includes(s.id)}
                    onChange={(e) => {
                      setSelected(
                        e.target.checked ? [...selected, s.id] : selected.filter((id) => id !== s.id)
                      );
                      setConsent(false);
                    }}
                  />
                  {s.name}
                </label>
                <p>{s.origin}</p>
                <small>
                  Загружен: {new Date(s.uploadedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}{' '}
                  МСК · SHA-256: <span className="hash">{s.sha256}</span>
                </small>
                <p>
                  <a href={`/api/territories/${t.id}/sources?source=${s.id}`} download>
                    Скачать оригинал
                  </a>
                </p>
                <details>
                  <summary>Проверить извлечённый текст</summary>
                  {(JSON.parse(s.segments) as Segment[]).map((p, i) => (
                    <div key={i}>
                      <strong>{p.location}</strong>
                      <pre className="source-text">{p.text}</pre>
                    </div>
                  ))}
                </details>
              </article>
            ))}
          </section>
          {canEdit && (
            <section className="panel">
              <h2>Запустить DATA AI</h2>
              {t.methodology === METHOD && (
                <p>
                  Делик получит задания по восьми направлениям и предложения для ручной проверки. Для XLSX
                  передаются извлечённые вводные, включая финансовые условия. Согласие не требуется для
                  расчёта на компьютере.
                </p>
              )}
              <p>
                Будут отправлены названия, сведения об источнике и извлечённый текст {selected.length}{' '}
                выбранных документов в OpenAI Agents API. Лимит одной сессии — 1 USD; фактическая доступность
                и стоимость зависят от API-проекта. Сырые файлы не отправляются. Облачная сессия удаляется
                после завершения; это не обещание немедленного удаления всех служебных записей провайдера.
              </p>
              <label className="source-choice">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={busy}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                Разрешаю передать выбранные материалы в OpenAI и выполнить платный анализ. Проверил состав и
                право передачи данных.
              </label>
              <button
                className="button"
                disabled={
                  busy ||
                  !configured ||
                  !selected.length ||
                  !consent ||
                  t.analyses.some((r) => r.status === 'running' || r.cleanup === 'pending')
                }
                onClick={() =>
                  void act(async () => {
                    await send(`/api/territories/${t.id}/analyze`, {
                      revision: t.revision,
                      sourceIds: selected,
                      consent,
                    });
                    setConsent(false);
                    setMessage('Черновик DATA AI готов. Проверьте выводы и цитаты.');
                  })
                }
              >
                Проанализировать выбранные документы
              </button>
            </section>
          )}
          <section className="panel">
            <h2>Отчёты DATA AI</h2>
            {!t.analyses.length && (
              <p>
                Анализ ещё не запускался. Загруженные сведения не считаются подтверждёнными автоматически.
              </p>
            )}
            {t.analyses.map((r) => {
              const report: DataReport | null = r.result ? JSON.parse(r.result) : null;
              return (
                <article key={r.id} className="source-card">
                  <h3>
                    {r.status === 'completed'
                      ? 'Черновик анализа'
                      : r.status === 'running'
                        ? 'Анализ выполняется'
                        : 'Анализ не завершён'}{' '}
                    · редакция {r.revision}
                  </h3>
                  <p>
                    {r.model} · {new Date(r.createdAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}{' '}
                    МСК · документов: {JSON.parse(r.sourceIds).length}
                  </p>
                  {r.revision !== t.revision && (
                    <p className="notice">
                      После анализа добавлены материалы. Этот отчёт относится к предыдущему составу
                      источников.
                    </p>
                  )}
                  {r.cleanup === 'pending' && (
                    <p className="error">
                      Облачная сессия ещё не закрыта. Повторный запуск заблокирован; требуется проверка
                      состояния.
                    </p>
                  )}
                  {canEdit && r.cleanup === 'pending' && (
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          await send(`/api/territories/${t.id}/analyze`, { action: 'cleanup', runId: r.id });
                          setMessage('Облачная сессия закрыта');
                        })
                      }
                    >
                      Остановить и закрыть облачную сессию
                    </button>
                  )}
                  {r.error && <p>Код результата: {r.error}. Достоверный отчёт не сохранён.</p>}
                  {report && (
                    <>
                      <p>{report.summary}</p>
                      {report.assignments && (
                        <details>
                          <summary>Поручения Делика по методике 1.0</summary>
                          {report.assignments.map((a) => (
                            <p key={a.role}>
                              <b>{a.role}</b> · {a.check}
                            </p>
                          ))}
                        </details>
                      )}
                      <h4>Сведения из документов — требуют проверки человеком</h4>
                      {report.facts.map((f, i) => (
                        <div key={i}>
                          <p>{f.statement}</p>
                          {f.evidence.map(citation)}
                        </div>
                      ))}
                      <h4>Предположения модели</h4>
                      <ul>
                        {report.assumptions.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                      <h4>Недостающие данные</h4>
                      <ul>
                        {report.gaps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                      <h4>Противоречия</h4>
                      {report.contradictions.map((c, i) => (
                        <div key={i}>
                          <p>{c.description}</p>
                          {c.evidence.map(citation)}
                        </div>
                      ))}
                      <h4>Следующие действия</h4>
                      <ul>
                        {report.nextSteps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </main>
  );
}
