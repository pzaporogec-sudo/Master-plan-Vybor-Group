import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { evaluate } from '../lib/affordable/calculate';
import { blank, draftSchema, directions, readiness } from '../lib/affordable/profile';
import { parseTemplate } from '../lib/affordable/import';
import { methodInstructions, methodReportSchema, validateReport, slots } from '../lib/data-contract';
import { extractDocument } from '../lib/documents';
import { example } from './method-fixture';
test('no inherited site and no bypass of G0, blockers or evidence', () => {
  const empty = blank();
  assert.equal(empty.g0.length, 10);
  assert.equal(evaluate(empty, false).selected, null);
  const d = example();
  assert.equal(evaluate(d, false).selected, null);
  assert.equal(readiness(d).route, 'green');
  d.surveys[2] = false;
  assert.equal(readiness(d).route, 'yellow');
  assert.equal(readiness(d).sla, false);
  assert.ok(evaluate(d, true).selected);
  d.g0[9] = ' ';
  assert.equal(evaluate(draftSchema.parse(d), true).selected, null);
  d.status[2] = 'stop';
  const r = evaluate(d, true);
  assert.equal(r.gate.route, 'red');
  assert.ok(r.comparisons.every((c) => !c.sell && !c.hold));
  assert.equal(r.agents.length, 8);
});
test('one reserve, commission after discount, water only for paid inputs, no double land', () => {
  const d = example();
  const r = evaluate(d, true);
  const s = r.selected!;
  assert.equal(s.count, 8);
  assert.equal(s.area, 42);
  assert.equal(s.land, 167000);
  assert.equal(s.fee, 8350);
  assert.equal(s.water, 6000);
  assert.equal(s.spend, 110000);
  assert.equal(s.profit, 54650);
  assert.equal(s.allUp, 51650);
  assert.equal(s.noWater, 48650);
  assert.equal(s.raise, Math.ceil(95350 / 3.8));
  assert.equal(r.comparisons[0].hold!.profit, 5650);
  assert.equal(r.comparisons[1].sell!.profit, 69650);
  assert.equal(r.comparisons[2].sell!.profit, 89650);
  d.change = 1000;
  assert.equal(evaluate(d, true).selected!.profit, 58450);
  d.scenario = 'I + Б';
  assert.equal(evaluate(d, true).selected!.profit, 95450);
  d.sellReserve = false;
  assert.equal(evaluate(d, true).selected!.count, 8);
});
test('optional expansion cannot change phase I and cannot import a second commission', () => {
  const d = example();
  d.phases[1].items[0].rate = null;
  assert.equal(evaluate(d, true).selected!.profit, 54650);
  d.scenario = 'I + А';
  assert.equal(evaluate(d, true).selected, null);
  assert.throws(() => draftSchema.parse({ ...d, commission: 7 }));
});
test('invalid area, exclusion, instalment discount, incompatible costs or price prevent calculation', () => {
  let d = example();
  for (const bad of [
    () => {
      d.phases[0].land[2] = 1.2;
    },
    () => {
      d.phases[0].land[11] = 6;
    },
    () => {
      d.phases[0].groups[0].total = 10;
    },
    () => {
      d.phases[0].groups[1].discount = 1;
    },
    () => {
      d.phases[0].items[9].rate = null;
    },
    () => {
      d.phases[0].rates[0] = 100;
    },
    () => {
      d.change = -50000;
    },
    () => {
      d.phases[0].groups[1].area = 6;
    },
  ]) {
    d = example();
    bad();
    assert.equal(evaluate(d, true).selected, null);
  }
});
test('monthly gap only after all four payment streams reconcile', () => {
  const d = example();
  assert.equal(evaluate(d, true).cash?.status, 'empty');
  d.cash = [[0, 0, 80000, 0]];
  assert.equal(evaluate(d, true).cash?.funding, null);
  d.cash.push([167000, 6000, 30000, 8350]);
  assert.equal(evaluate(d, true).cash?.funding, 80000);
  d.sellReserve = false;
  assert.equal(evaluate(d, true).cash?.status, 'mismatch');
});
test('template v1 contains no inherited price or clearance; rejects invalid files', async () => {
  const segments = await extractDocument('blank.xlsx', await readFile('public/affordable-v1.xlsx'));
  const t = parseTemplate('blank.xlsx', JSON.stringify(segments))!;
  assert.equal(t.name, '');
  assert.equal(t.finance.phases[0].groups.length, 0);
  assert.ok(t.finance.phases.every((p) => p.items.every((q) => q.rate === null)));
  assert.ok(!('g0' in t.finance));
  await assert.rejects(extractDocument('data.xlsx', Buffer.from('not a workbook')), /TEMPLATE/);
});
test('method instructions cover all directions and numeric proposals require matching evidence', () => {
  const sources = [
    { id: 'one', name: 'a', origin: 'b', segments: [{ location: 'A', text: 'Площадь 53 сотки.' }] },
  ];
  const evidence = [{ sourceId: 'one', location: 'A', quote: 'Площадь 53 сотки.' }];
  const raw = {
    summary: '',
    facts: [],
    gaps: [],
    assumptions: [],
    contradictions: [],
    nextSteps: [],
    assignments: directions.map((role) => ({ role, check: 'Уточнить' })),
    proposals: [{ field: slots[1], value: 53, evidence }],
  };
  assert.ok(directions.every((k) => methodInstructions.includes(k)));
  assert.ok(z.toJSONSchema(methodReportSchema));
  assert.equal(validateReport(raw, sources, true).proposals?.length, 1);
  raw.proposals[0].value = 88;
  assert.equal(validateReport(raw, sources, true).proposals?.length, 0);
  evidence[0].sourceId = 'foreign';
  assert.throws(() => validateReport(raw, sources, true), /INVALID_CITATION/);
  raw.proposals = [];
  raw.assignments[0] = raw.assignments[1];
  assert.throws(() => validateReport(raw, sources, true));
});
test('family affordability and measured network lengths never inflate land income', () => {
  const d = example();
  d.family = [20000, 130000, 5000, 500, 140000];
  d.lengths[0] = [80, null, 40];
  const r = evaluate(d, true);
  assert.equal(r.family, 155000);
  assert.equal(r.familyGap, 15000);
  assert.equal(r.alternative, 24500);
  assert.deepEqual(r.lengths, [10, null, 5]);
  assert.equal(r.selected!.profit, 54650);
  d.scenario = 'I + А';
  assert.deepEqual(evaluate(d, true).lengths, [null, null, null]);
});

test('геометрия кварталов и замена покрытия входят в задания агентов и Делику', () => {
  const result = evaluate(example(), true);
  for (const [id, rules] of Object.entries({
    PLAN: ['прямоугольные участки', 'без изгибов', 'параллельны', 'тыловую линию'],
    GEO: ['по координатам', 'геометрия не проверена'],
    AUDIT: ['номера и причины отклонений'],
    ENGINEERING: ['замену покрытия', 'без перекрытий'],
  })) {
    const row = result.agents.find((a) => a.id === id);
    assert.ok(row);
    for (const rule of rules) assert.ok(row.task.includes(rule));
    assert.ok(methodInstructions.includes(row.task));
  }
});
