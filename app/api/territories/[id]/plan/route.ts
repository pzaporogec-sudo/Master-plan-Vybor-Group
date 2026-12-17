import { z } from 'zod';
import { db } from '@/lib/db';
import { body, localRequest, user } from '@/lib/auth';
import { dataFailure } from '@/lib/data-errors';
import { draftSchema, METHOD } from '@/lib/affordable/profile';
import { matches, parseTemplate } from '@/lib/affordable/import';
import { evaluate } from '@/lib/affordable/calculate';

const stamp = { revision: z.number().int().positive(), version: z.number().int().nonnegative() };
const requestSchema = z.discriminatedUnion('action', [
  z.object({ ...stamp, action: z.literal('save'), inputs: draftSchema }).strict(),
  z
    .object({ ...stamp, action: z.literal('calculate'), confirmed: z.literal(true), inputs: draftSchema })
    .strict(),
  z
    .object({
      ...stamp,
      action: z.literal('review'),
      planId: z.string(),
      decision: z.enum(['accepted', 'returned']),
      comment: z.string().trim().min(5).max(1000),
    })
    .strict(),
]);
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    localRequest(req);
    const actor = await user();
    if (!actor) throw Error('UNAUTHORIZED');
    const { id } = await params;
    const parsed = requestSchema.safeParse(await body(req, 180000));
    if (!parsed.success)
      return Response.json(
        { error: 'Проверьте заполнение полей, единицы и подтверждение данных.' },
        { status: 400 }
      );
    const data = parsed.data;
    if (actor.role !== (data.action === 'review' ? 'expert' : 'developer')) throw Error('FORBIDDEN');
    return await db.$transaction(async (tx) => {
      const t = await tx.territory.findUnique({
        where: { id },
        include: { sources: { select: { id: true, sha256: true, name: true, origin: true } } },
      });
      if (!t) throw Error('NOT_FOUND');
      if (t.methodology !== METHOD) throw Error('FORBIDDEN');
      if (data.revision !== t.revision || data.version !== t.planVersion) throw Error('CONFLICT');
      if (data.action === 'review') {
        const plan = await tx.territoryPlan.findFirst({
          where: {
            id: data.planId,
            territoryId: id,
            revision: t.revision,
            version: t.planVersion,
            methodology: METHOD,
          },
          include: { review: true },
        });
        if (!plan?.report || plan.review) throw Error('CONFLICT');
        if (plan.authorId === actor.id) throw Error('FORBIDDEN');
        await tx.planReview.create({
          data: { planId: plan.id, decision: data.decision, comment: data.comment, reviewerId: actor.id },
        });
        return Response.json({ ok: true });
      }
      const inputs = data.inputs;
      const source = t.sources.find((s) => s.id === inputs.sourceId);
      if (inputs.sourceId && !source) throw Error('INPUT');
      if (source?.name.toLowerCase().endsWith('.xlsx')) {
        const workbook = await tx.sourceDocument.findUniqueOrThrow({
          where: { id: source.id },
          select: { segments: true },
        });
        const tpl = parseTemplate(source.name, workbook.segments);
        if (!tpl || !matches(t.name, tpl))
          return Response.json(
            { error: 'Название в ячейке C5 должно совпадать с названием территории.' },
            { status: 422 }
          );
      }
      const result = evaluate(inputs, !!source);
      if (data.action === 'calculate' && !result.selected) {
        return Response.json(
          { error: 'Расчёт недоступен. ' + result.blockers.slice(0, 3).join(' / '), issues: result.blockers },
          { status: 422 }
        );
      }
      const updated = await tx.territory.updateMany({
        where: { id, revision: data.revision, planVersion: data.version, methodology: METHOD },
        data: { planVersion: { increment: 1 } },
      });
      if (updated.count !== 1) throw Error('CONFLICT');
      const report = data.action === 'calculate' ? { ...result, sources: t.sources } : null;
      const plan = await tx.territoryPlan.create({
        data: {
          territoryId: id,
          version: data.version + 1,
          revision: t.revision,
          methodology: METHOD,
          authorId: actor.id,
          inputs: JSON.stringify(inputs),
          report: report ? JSON.stringify(report) : null,
        },
      });
      return Response.json(
        { id: plan.id, version: plan.version, report },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    });
  } catch (e) {
    return dataFailure(e);
  }
}
