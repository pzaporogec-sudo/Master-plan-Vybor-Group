import { redirect } from 'next/navigation';
import { user } from '@/lib/auth';
import { db } from '@/lib/db';
import DataWorkspace from './workspace';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ territory?: string }> }) {
  const { territory } = await searchParams;
  const actor = await user();
  if (!actor) redirect('/?next=data-ai');
  const territories = await db.territory.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      plans: { orderBy: { version: 'desc' }, take: 1, select: { version: true, revision: true } },
      sources: {
        select: { id: true, name: true, origin: true, sha256: true, segments: true, uploadedAt: true },
      },
      analyses: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          revision: true,
          status: true,
          sourceIds: true,
          result: true,
          error: true,
          model: true,
          cleanup: true,
          createdAt: true,
        },
      },
    },
  });
  return (
    <DataWorkspace
      initialId={territory}
      territories={JSON.parse(JSON.stringify(territories))}
      canEdit={actor.role === 'developer'}
      configured={!!process.env.OPENAI_API_KEY}
    />
  );
}
