import { db } from '@/lib/db';
import { user } from '@/lib/auth';
import Workspace from './workspace';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{next?:string}>}){
 const openData=(await searchParams).next==='data-ai';
 const actor=await user();
 const projects=actor?await db.project.findMany({orderBy:{createdAt:'asc'},include:{runs:{orderBy:{createdAt:'desc'},take:1,include:{review:true}},events:{orderBy:{createdAt:'desc'},take:30}}}):[];
 return <Workspace openData={openData} actor={actor?{id:actor.id,name:actor.name,role:actor.role}:null} projects={JSON.parse(JSON.stringify(projects))}/>;
}
