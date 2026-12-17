// Read only user input cells. No formula evaluator, remote links, macros or file extraction.
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
const fail = () => {
  throw new Error('TEMPLATE');
};
const elements = (n, name) => Array.from(n.getElementsByTagNameNS('*', name));
export async function readTemplate(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const names = Object.keys(zip.files);
  if (
    names.length > 160 ||
    names.some((n) => /vbaProject|externalLinks|embeddings|activeX|macrosheets/i.test(n))
  )
    fail();
  let bytes = 0;
  async function xml(name) {
    const file = zip.file(name);
    if (!file) fail();
    const chunks = [];
    await new Promise((resolve, reject) => {
      const stream = file.nodeStream('nodebuffer');
      stream
        .on('data', (part) => {
          if ((bytes += part.length) > 5_000_000) {
            stream.pause();
            reject(Error('TEMPLATE'));
            return;
          }
          chunks.push(part);
        })
        .once('end', resolve)
        .once('error', reject);
    });
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) fail();
    const doc = new DOMParser({
      errorHandler: { warning: fail, error: fail, fatalError: fail },
    }).parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('*').length > 45000) fail();
    return doc;
  }
  const list = elements(await xml('xl/workbook.xml'), 'sheet');
  const rel = elements(await xml('xl/_rels/workbook.xml.rels'), 'Relationship');
  const strings = zip.file('xl/sharedStrings.xml')
    ? elements(await xml('xl/sharedStrings.xml'), 'si').map((t) => t.textContent)
    : [];
  async function sheet(name) {
    const matches = list.filter((s) => s.getAttribute('name') === name);
    if (matches.length !== 1) fail();
    const id = matches[0].getAttributeNS(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'id'
    );
    const path = rel
      .find((x) => x.getAttribute('Id') === id)
      ?.getAttribute('Target')
      ?.replace(/^\/xl\//, '');
    if (!path || !/^worksheets\/sheet\d+\.xml$/.test(path)) fail();
    const values = new Map();
    for (const c of elements(await xml('xl/' + path), 'c')) {
      const cell = c.getAttribute('r');
      if (values.has(cell)) fail();
      const v = elements(c, 'v')[0]?.textContent;
      const type = c.getAttribute('t');
      values.set(
        cell,
        elements(c, 'f').length || type === 'e'
          ? undefined
          : type === 's'
            ? strings[Number(v)]
            : type === 'inlineStr'
              ? elements(c, 'is')[0]?.textContent
              : (v ?? '')
      );
    }
    const val = (k) => {
      if (values.has(k) && values.get(k) === undefined) fail();
      return String(values.get(k) ?? '').trim();
    };
    const num = (k, factor = 1) => {
      const raw = val(k);
      if (!raw) return null;
      const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(n)) fail();
      return n * factor;
    };
    return { val, num };
  }
  const u = await sheet('Условия'),
    l = await sheet('Земля'),
    g = await sheet('Продажи'),
    s = await sheet('Смета'),
    m = await sheet('Деньги');
  if (
    u.val('B7') !== 'Состав расчёта' ||
    l.val('B6') !== 'Контуров по ведомости, шт.' ||
    g.val('D6') !== 'Шт.' ||
    s.val('B7') !== 'Покупка земли деньгами' ||
    m.val('B6') !== 'Месяц' ||
    !['Продать', 'Оставить'].includes(u.val('C8'))
  )
    fail();
  const phases = ['C', 'D', 'E'].map((col, i) => {
    const groups = [];
    for (let j = 7 + i * 14; j < 17 + i * 14; j++) {
      if (![...'BCDEFGH'].some((c) => g.val(c + j))) continue;
      groups.push({
        name: g.val('B' + j),
        kind: g.val('C' + j),
        count: g.num('D' + j),
        area: g.num('E' + j),
        price: g.num('F' + j),
        total: g.num('G' + j),
        discount: g.num('H' + j),
      });
    }
    const items = Array.from({ length: 20 }, (_, j) => {
      const n = j + 7 + i * 24;
      if (i > 0 && s.val('B' + n) !== s.val('B' + (7 + j))) fail();
      return {
        qty: s.num('C' + n),
        rate: s.num('D' + n),
        reserve: s.num('E' + n, 100),
        note: s.val('G' + n),
      };
    });
    return {
      rowLabels: Array.from({ length: 20 }, (_, n) => s.val('B' + (7 + n + i * 24))),
      land: [6, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20].map((n) => l.num(col + n)),
      groups,
      items,
      rates: [u.num(col + '14', 100), u.num(col + '15', 100), u.num(col + '16'), u.num(col + '17')],
    };
  });
  const cash = Array.from({ length: 36 }, (_, j) => [...'CDEF'].map((c) => m.num(c + (7 + j))));
  while (cash.length && cash.at(-1).every((n) => n === null)) cash.pop();
  return {
    methodology: 'affordable-v1',
    name: u.val('C5'),
    edition: u.val('C6'),
    finance: {
      phases,
      cash,
      scenario: u.val('C7'),
      sellReserve: u.val('C8') === 'Продать',
      target: u.num('C9'),
      stress: u.num('C10', 100),
      change: u.num('C11'),
    },
  };
}
