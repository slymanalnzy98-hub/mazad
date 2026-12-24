// كل جملة في ملف الأصوات موجودة بصيغها الثلاث
const test = require('node:test');
const assert = require('node:assert/strict');
require('../trial-words.js');
const W = globalThis.Words;
test('53 تسجيل: 23 ثابتة و10 × 3 صيغ', () => {
  assert.equal(Object.keys(W.FIXED).length, 23);
  assert.equal(Object.keys(W.FORMS).length, 10);
  for (const n of Object.keys(W.FORMS)) assert.equal(new Set(W.FORMS[n]).size, 3, 'الصيغ مختلفة ' + n);
  assert.equal(W.line(24, 'f'), 'نصيبِك!'); assert.equal(W.line(24, 'group'), 'نصيبكم!'); assert.equal(W.line(7), 'باااع!');
  assert.equal(W.raise(1200), 'عليّ بـ 1,200');
});
