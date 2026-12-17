import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { example, syntheticWorkbook } from './method-fixture';
import { METHOD } from '../lib/affordable/profile';
const url = process.env.TEST_URL ?? 'http://127.0.0.1:3101';
let cookie = '',
  count = 0;
async function request(path: string, payload: unknown, expected = 200, origin = url) {
  const isForm = payload instanceof FormData;
  const res = await fetch(url + path, {
    method: payload ? 'POST' : 'GET',
    headers: { Origin: origin, Cookie: cookie, ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
    body: isForm ? payload : payload ? JSON.stringify(payload) : undefined,
  });
  assert.equal(res.status, expected, path + ' ' + (res.ok ? '' : (await res.clone().text()).slice(0, 200)));
  count++;
  return res;
}
async function login(role: string) {
  cookie = (await request('/api/login', { role })).headers.get('set-cookie')!.split(';')[0];
}
function upload(name: string, content: BlobPart) {
  const f = new FormData();
  f.set('file', new File([content], name));
  f.set('origin', 'Синтетический тест');
  return f;
}
async function main() {
  await login('developer');
  const t = await (await request('/api/territories', { name: 'Учебный расчёт методики' })).json();
  assert.equal(t.methodology, METHOD);
  const base = '/api/territories/' + t.id,
    plan = base + '/plan';
  assert.match(await (await request('/data-ai/' + t.id, null)).text(), /Проверка G0/);
  const source = await (
    await request(base + '/sources', upload('test.txt', 'Синтетический план участка'))
  ).json();
  const inputs = example();
  inputs.sourceId = source.id;
  const data = { action: 'calculate', revision: 2, version: 0, confirmed: true, inputs };
  await request(plan, data, 403, 'https://different.example');
  await request(plan, { ...data, confirmed: false }, 400);
  await request(plan, { ...data, inputs: { ...inputs, sourceId: 'other' } }, 400);
  await request(plan, { ...data, inputs: { ...inputs, status: ['stop', 'ok', 'ok', 'ok'] } }, 422);
  await request(plan, { ...data, inputs: { ...inputs, g0: Array(10).fill('') } }, 422);
  await request(plan, { action: 'save', revision: 2, version: 0, inputs });
  await request(plan, data, 409);
  data.version = 1;
  const r = await (await request(plan, data)).json();
  assert.equal(r.report.selected.profit, 54650);
  assert.equal(r.report.agents.length, 8);
  const review = {
    action: 'review',
    revision: 2,
    version: 2,
    planId: r.id,
    decision: 'accepted',
    comment: 'Сверка синтетического теста',
  };
  await request(plan, review, 403);
  await login('expert');
  await request(plan, data, 403);
  await request(plan, review);
  await request(plan, review, 409);
  await login('developer');
  const fresh = await (
    await request(base + '/sources', upload('correction.md', 'Тестовое изменение'))
  ).json();
  assert.ok(fresh.id);
  data.version = 2;
  await request(plan, data, 409);
  const page = await (await request('/data-ai/' + t.id, null)).text();
  assert.match(page, /Подтверждения и проверка прежней версии/);
  const blank = await readFile('public/affordable-v1.xlsx');
  const item = await (await request(base + '/sources', upload('test.xlsx', new Uint8Array(blank)))).json();
  assert.equal(item.applied, false);
  assert.equal(item.workbook, true);
  await request(plan, { ...data, revision: 4, inputs: { ...inputs, sourceId: item.id } }, 422);
  await request(base + '/sources', upload('broken.xlsx', 'not xml'), 400);
  const alt = await (await request('/api/territories', { name: 'Только данные', methodology: null })).json();
  await request('/api/territories/' + alt.id + '/plan', data, 403);
  await request('/data-ai/' + alt.id, null, 404);
  const target = await (await request('/api/territories', { name: 'Тестовый квартал' })).json();
  const linked = await (
    await request(
      '/api/territories/' + target.id + '/sources',
      upload('synthetic.xlsx', new Uint8Array(await syntheticWorkbook()))
    )
  ).json();
  assert.equal(linked.applied, true);
  const report = await (await request('/data-ai/' + target.id, null)).text();
  assert.match(report, /Версия 1/);
  assert.match(report, /Ожидает расчёта/);
  await login('admin');
  await request(plan, data, 403);
  await request('/api/login', { logout: true });
  await request(plan, data, 401);
  console.log(
    'PASS: ' + count + ' local HTTP checks of methodology, versioning and review. No external API calls.'
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
