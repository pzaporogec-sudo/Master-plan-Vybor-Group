import { z } from 'zod';
import { g0Labels } from './domain';
import { directions, agentTasks, landTitles, rateTitles, costs, TITLE } from './affordable/profile';
export const segmentSchema = z.object({ location: z.string().max(100), text: z.string().min(1).max(12000) });
export type Segment = z.infer<typeof segmentSchema>;
const evidence = z.object({ sourceId: z.string(), location: z.string(), quote: z.string().min(1).max(1500) });
export const reportSchema = z.object({
  summary: z.string().max(3000),
  facts: z
    .array(z.object({ statement: z.string().max(1500), evidence: z.array(evidence).min(1).max(5) }))
    .max(40),
  assumptions: z.array(z.string().max(1000)).max(20),
  gaps: z.array(z.string().max(1000)).max(30),
  contradictions: z
    .array(z.object({ description: z.string().max(1500), evidence: z.array(evidence).min(2).max(5) }))
    .max(15),
  nextSteps: z.array(z.string().max(1000)).max(20),
});
export const slots = [...landTitles, ...rateTitles, ...costs.map((c) => c + ' (весь бюджет, ₽)')] as [
  string,
  ...string[],
];
export const methodReportSchema = reportSchema.extend({
  assignments: z.array(z.object({ role: z.enum(directions), check: z.string().min(1).max(900) })).length(8),
  proposals: z
    .array(
      z.object({
        field: z.enum(slots),
        value: z.number().min(0).max(1e12),
        evidence: z.array(evidence).length(1),
      })
    )
    .max(36),
});
export type MethodReport = z.infer<typeof methodReportSchema>;
export type DataReport = z.infer<typeof reportSchema> &
  Partial<Pick<MethodReport, 'assignments' | 'proposals'>>;
export const methodInstructions = [
  'Делик координирует разбор по методике «' +
    TITLE +
    '». Сформируй assignments ровно по одному заданию каждому из восьми направлений с учётом пробелов конкретных источников. Это задания к проверке, без согласований.',
  'Десять оснований G0 по порядку. ' + g0Labels.join(' / '),
  'В Excel 1.0 блоки phases идут в порядке I, II А, II Б. Массив land по порядку — ' +
    landTitles.join(' / ') +
    '. Массив rates — ' +
    rateTitles.join(' / ') +
    '. Сметные строки items — ' +
    costs.join(' / ') +
    '. Составляющие qty, rate, reserve означают количество, ставку и процент запаса. Цены групп до скидок. Не предлагай повторный импорт заполненных значений из этой книги.',
  ...agentTasks.map((a) => a.id + ' — ' + a.task),
  'Отделяй продажу участков от домов, первую очередь от двух альтернатив расширения, ранее проданное и передачу землёй от временного резерва. Не переноси параметры других территорий. Не обещай 72 часа.',
  'В proposals предлагай только прямо названные однозначные значения первой очереди в запрошенных единицах. Одна запись на поле. Приводи дословную цитату с числом и единицей. Для сметы нужна полная сумма по статье с резервом, не тариф. Не переводи гектары в сотки, миллионы в рубли и доли в проценты. При сомнении пропусти значение. Не вычисляй прибыль.',
].join('\n');
export type EvidenceSource = { id: string; name: string; origin: string; segments: Segment[] };
export function validateReport(value: unknown, sources: EvidenceSource[], method = false) {
  const report: DataReport = method ? methodReportSchema.parse(value) : reportSchema.parse(value);
  if (method && new Set(report.assignments?.map((a) => a.role)).size !== directions.length)
    throw Error('INVALID_CITATION');
  for (const entry of [...report.facts, ...report.contradictions, ...(report.proposals ?? [])])
    for (const e of entry.evidence) {
      const source = sources.find((s) => s.id === e.sourceId);
      if (!source?.segments.some((s) => s.location === e.location && s.text.includes(e.quote)))
        throw new Error('INVALID_CITATION');
    }
  if (report.proposals) {
    const values = report.proposals;
    report.proposals = values.filter((p) => {
      const nums = p.evidence[0].quote.match(/-?\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?/g) ?? [];
      return (
        values.filter((q) => q.field === p.field).length === 1 &&
        nums.some((n) => Number(n.replace(/\s/g, '').replace(',', '.')) === p.value)
      );
    });
  }
  return report;
}
export function textSegments(text: string): Segment[] {
  if (text.length > 100000) throw new Error('TEXT_LIMIT');
  if (!text.trim() || text.includes('\u0000')) throw new Error('NO_TEXT');
  return Array.from({ length: Math.ceil(text.length / 6000) }, (_, i) => ({
    location: `Фрагмент ${i + 1}`,
    text: text.slice(i * 6000, (i + 1) * 6000),
  }));
}
