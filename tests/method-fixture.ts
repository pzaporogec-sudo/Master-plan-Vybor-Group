import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { blank, emptyGroup } from '../lib/affordable/profile';
export function example() {
  const d = blank();
  d.basis = 'Учебные значения, план 1';
  d.sourceId = 'local';
  d.g0 = d.g0.map((_, n) => 'Учебное основание ' + (n + 1));
  d.status.fill('ok');
  d.surveys.fill(true);
  d.sellReserve = true;
  d.target = 150000;
  const p = d.phases[0];
  p.land = [10, 53, 1, 6, 1, 5, 0, 0, 82, 10, 14, 5];
  p.rates = [5, 50, 1000, 500];
  p.groups = [
    {
      ...emptyGroup(),
      kind: 'Фикс.',
      name: 'Фиксированная',
      count: 3,
      area: 15,
      price: 20000,
      discount: 1000,
    },
    { ...emptyGroup(), kind: 'Рассрочка', name: 'Взносы', count: 1, area: 5, price: 18000 },
    { ...emptyGroup(), kind: 'Новая цена', name: 'Последующие', count: 2, area: 10, total: 42000 },
    { ...emptyGroup(), kind: 'Резерв', name: 'Под дома', count: 2, area: 12, price: 25000 },
  ];
  p.items.forEach((q) => (q.rate = 0));
  p.items[0].rate = 80000;
  p.items[2] = { qty: 10, rate: 1000, reserve: 15, note: 'Учебный расчёт' };
  p.items[4].rate = 12000;
  p.items[7].rate = 6500;
  for (const n of [1, 2]) {
    const a = d.phases[n];
    a.land = [n, n * 5, 0, 0, 0, 0, 0, 0, null, null, null, null];
    a.rates = [0, 0, 0, 0];
    a.groups = [
      { ...emptyGroup(), kind: 'Новая цена', name: 'Дополнительные', count: n, area: n * 5, price: 20000 },
    ];
    a.items.forEach((i) => (i.rate = 0));
    a.items[2].rate = 5000;
  }
  return d;
}

// Populate only literal input cells in memory; no customer workbook in tests.
export async function syntheticWorkbook() {
  const z = await JSZip.loadAsync(await readFile('public/affordable-v1.xlsx'));
  const p = example().phases[0];
  for (const i of [2, 3, 4, 5]) {
    const path = 'xl/worksheets/sheet' + i + '.xml';
    let xml = await z.file(path)!.async('string');
    function set(k: string, value: string | number | null) {
      if (value === null) return;
      const cell = new RegExp('<x:c r="' + k + '"[^>]*?(?:/>|>.*?</x:c>)');
      if (!cell.test(xml)) throw Error(k);
      xml = xml.replace(
        cell,
        '<x:c r="' +
          k +
          '" t="' +
          (typeof value === 'number' ? 'n' : 'str') +
          '"><x:v>' +
          value +
          '</x:v></x:c>'
      );
    }
    if (i === 2) {
      set('C5', 'Тестовый квартал');
      set('C6', 'Условные значения');
      set('C8', 'Продать');
      p.rates.forEach((v, n) => set('C' + (n + 14), n < 2 ? v! / 100 : v));
    }
    if (i === 3) p.land.forEach((v, n) => set('C' + (n < 8 ? n + 6 : n + 9), v));
    if (i === 4)
      p.groups.forEach((g, n) =>
        [g.name, g.kind, g.count, g.area, g.price, g.total, g.discount].forEach((v, a) =>
          set('BCDEFGH'[a] + (7 + n), v)
        )
      );
    if (i === 5)
      p.items.forEach((q, n) => {
        set('C' + (7 + n), q.qty);
        set('D' + (7 + n), q.rate);
        set('E' + (7 + n), q.reserve! / 100);
      });
    z.file(path, xml);
  }
  return z.generateAsync({ type: 'uint8array' });
}
