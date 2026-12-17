import { notFound, redirect } from 'next/navigation';
import { user } from '@/lib/auth';
import { db } from '@/lib/db';
import { METHOD, blank, draftSchema } from '@/lib/affordable/profile';
import { parseTemplate } from '@/lib/affordable/import';
import type { DataReport } from '@/lib/data-contract';
import Plan from './plan';
import './plan.css';

export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await user();
  if (!actor) redirect('/?next=data-ai');
  const { id } = await params;
  const t = await db.territory.findUnique({
    where: { id },
    include: {
      sources: {
        orderBy: { uploadedAt: 'desc' },
        select: { id: true, name: true, origin: true, segments: true },
      },
      plans: { take: 12, orderBy: { version: 'desc' }, include: { review: true } },
    },
  });
  if (!t || t.methodology !== METHOD) notFound();
  const last = t.plans[0];
  const stale = !!last && last.revision !== t.revision;
  const draft = last ? draftSchema.parse(JSON.parse(last.inputs)) : blank();
  if (!last && t.sources.length === 1) draft.sourceId = t.sources[0].id;
  if (stale) {
    // Never carry attestations or independent review across a change in evidence.
    const next = blank();
    draft.g0 = next.g0;
    draft.status = next.status;
    draft.surveys = next.surveys;
  }
  const current = await db.dataAnalysis.findFirst({
    where: { territoryId: id, revision: t.revision, status: 'completed' },
    orderBy: { createdAt: 'desc' },
    select: { result: true },
  });
  const notes: DataReport | undefined = current?.result ? JSON.parse(current.result) : undefined;
  return (
    <Plan
      key={[t.id, t.revision, t.planVersion, last?.review?.id].join('/')}
      id={t.id}
      name={t.name}
      role={actor.role}
      version={t.planVersion}
      revision={t.revision}
      initial={draft}
      stale={stale}
      sources={t.sources.map(({ id, name, origin, segments }) => ({
        id,
        name,
        origin,
        template: parseTemplate(name, segments),
      }))}
      assignments={notes?.assignments ?? []}
      proposals={notes?.proposals ?? []}
      history={t.plans.map((p) => ({
        id: p.id,
        version: p.version,
        revision: p.revision,
        date: p.createdAt.toISOString(),
        report: p.report ? JSON.parse(p.report) : null,
        decision: p.review?.decision,
        comment: p.review?.comment,
      }))}
    />
  );
}
