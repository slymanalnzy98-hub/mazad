// اختبارات قوانين نسخة التجربة. التشغيل: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('../trial-engine.js');

const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'questions.js'), 'utf8') + '\nthis.BANK = BANK;', ctx);
const BANK = ctx.BANK;
const CATS = T.playableCats(BANK).slice(0, 5);

const step = (s, a) => { const r = T.reduce(s, a); assert.ok(r.ok, `${a.type} رُفضت: ${r.error}`); return r.state; };
const begin = (mode = 'open', seed = 3) => {
  let s = T.create({ seed });
  s = step(s, { type: 'configure', devices: 3, bidMode: mode });
  return step(s, { type: 'start', bank: BANK, cats: CATS, seed });
};
// يختار بطاقة ويوصل لمرحلة السؤال بمزايدة معيّنة للفريق صاحب الدور
function toQuestion(s, lvl, amount, now = 0) {
  s = step(s, { type: 'pick', team: s.turn, col: s.board.findIndex(c => !c.cards[lvl - 1].used), lvl, now });
  { const cap = T.capFor(s, s.turn), floor = Math.min(T.DEFAULTS.min[lvl - 1], cap); amount = Math.max(floor, Math.min(amount, cap)); } // داخل المسموح
  if (s.bidMode === 'open') {
    s = step(s, { type: 'raise', team: s.turn, inc: amount, now });
    s = step(s, { type: 'pass', team: 1 - s.turn, now });
  } else {
    s = step(s, { type: 'secret', team: s.turn, amount, now });
    s = step(s, { type: 'secret', team: 1 - s.turn, amount: Math.min(T.DEFAULTS.min[lvl - 1], T.capFor(s, 1 - s.turn), amount - 1 > 0 ? Math.max(Math.min(T.DEFAULTS.min[lvl - 1], T.capFor(s, 1 - s.turn)), 0) : 0), now });
    s = step(s, { type: 'toQuestion', now });
  }
  return s;
}

test('البنك فيه 5 فئات على الأقل تنفع للوحة', () => {
  assert.ok(CATS.length === 5, 'لازم 5 فئات فيها سهل ووسط وصعب');
});

test('الصيغتين القديمة والجديدة تنقرى', () => {
  const old = T.normalize(['سؤال؟', ['أ', 'ب', 'ج', 'د'], 2], 'x', 0, 3);
  assert.equal(old.a, 'ج'); assert.equal(old.lvl, 1);
  const neu = T.normalize({ q: 'سؤال؟', a: 'جواب قصير', opts: ['أ', 'ب', 'ج', 'د'], ai: 1, lvl: 3 }, 'x', 0, 3);
  assert.equal(neu.a, 'جواب قصير'); assert.equal(neu.lvl, 3);
  assert.equal(T.normalize({ q: 'ناقص', opts: ['أ'], ai: 0 }, 'x', 0, 1), null);
});

test('البداية: 5000 لكل فريق، ولوحة 5 × 3، ولازم 5 فئات بالضبط', () => {
  const s = begin();
  assert.deepEqual(s.teams.map(t => t.coins), [5000, 5000]);
  assert.equal(s.board.length, 5); assert.ok(s.board.every(c => c.cards.length === 3 && c.cards.every((k, i) => k.lvl === i + 1)));
  assert.equal(s.phase, 'board');
  const r = T.reduce(T.create(), { type: 'start', bank: BANK, cats: CATS.slice(0, 4) });
  assert.equal(r.ok, false);
});

test('بس الفريق صاحب الدور يختار، والبطاقة ما تنختار مرتين', () => {
  let s = begin();
  assert.equal(T.reduce(s, { type: 'pick', team: 1 - s.turn, col: 0, lvl: 1 }).ok, false);
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 1 });
  assert.equal(s.phase, 'bid'); assert.equal(s.cur.lvl, 1);
});

test('المزايدة العلنية: أقل شي حسب الصعوبة، وكل زيادة لازم أعلى، وترجّع العداد', () => {
  let s = begin('open');
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 2, now: 0 });
  const a = s.turn, b = 1 - a;
  s = step(s, { type: 'raise', team: a, inc: 100, now: 1000 });
  assert.equal(s.top.amount, 400, 'أول مزايدة ما تنزل عن 400 في الوسط');
  assert.equal(s.deadline, 1000 + 5000);
  assert.equal(T.reduce(s, { type: 'raise', team: a, inc: 100 }).ok, false, 'المتصدر ما يزايد على نفسه');
  s = step(s, { type: 'raise', team: b, inc: 200, now: 2000 });
  assert.deepEqual(s.top, { team: b, amount: 600 });
  assert.equal(T.reduce(s, { type: 'sold', now: 3000 }).ok, false, 'العداد ما خلص');
  s = step(s, { type: 'sold', now: 7000 });
  assert.equal(s.phase, 'question'); assert.equal(s.answering, b); assert.equal(s.stake, 600);
  assert.equal(s.deadline, 7000 + 25000, 'وقت الوسط 25 ثانية');
});

test('المزايدة العلنية: لو ما أحد زايد، صاحب الدور ياخذها بأقل مبلغ', () => {
  let s = begin('open');
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 3, now: 0 });
  s = step(s, { type: 'sold', now: 11000 });
  assert.equal(s.answering, s.turn); assert.equal(s.stake, 600);
});

test('المزايدة السرية: الأعلى ياخذ، والأقل من الحد مرفوض', () => {
  let s = begin('secret');
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 1 });
  assert.equal(T.reduce(s, { type: 'secret', team: 0, amount: 100 }).ok, false);
  s = step(s, { type: 'secret', team: 0, amount: 300 });
  assert.equal(s.phase, 'bid');
  s = step(s, { type: 'secret', team: 1, amount: 700 });
  assert.equal(s.phase, 'reveal'); assert.deepEqual(s.top, { team: 1, amount: 700 });
  s = step(s, { type: 'toQuestion', now: 0 });
  assert.equal(s.deadline, 20000, 'وقت السهل 20 ثانية');
});

test('صح = تاخذون المزايدة من الخصم، والدور ينتقل للفريق الثاني', () => {
  let s = begin();
  const turn = s.turn;
  s = toQuestion(s, 1, 500);
  const t = s.answering;
  // الهوست يحكم بدون كشف الجواب للغرفة
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: true });
  assert.equal(s.teams[t].coins, 5500); assert.equal(s.teams[1 - t].coins, 4500); assert.equal(s.phase, 'result');
  s = step(s, { type: 'next' });
  assert.equal(s.phase, 'board'); assert.equal(s.turn, 1 - turn); assert.equal(s.asked, 1);
});

test('غلط = تعطون المزايدة للخصم، وسرقة صح تاخذ نفس المبلغ من اللي غلط', () => {
  let s = begin();
  s = toQuestion(s, 2, 600, 0);
  const t = s.answering, o = 1 - t;
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: false });
  assert.equal(s.teams[t].coins, 4400); assert.equal(s.teams[o].coins, 5600); assert.equal(s.phase, 'stealOffer');
  s = step(s, { type: 'steal', team: o, yes: true, now: 1000 });
  assert.equal(s.answering, o); assert.equal(s.stealing, true); assert.equal(s.deadline, 11000);
  assert.equal(s.teams[o].steals, 2);
  assert.equal(T.reduce(s, { type: 'life', kind: 'call' }).ok, false, 'بدون مساعدات في السرقة');
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: true });
  assert.equal(s.teams[o].coins, 6200); assert.equal(s.teams[t].coins, 3800);
  assert.equal(s.stats.biggestSteal.amount, 600);
});

test('سرقة غلط = يعطون نص المبلغ للفريق الثاني', () => {
  let s = begin();
  s = toQuestion(s, 3, 800);
  const o = 1 - s.answering;
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: false });
  s = step(s, { type: 'steal', yes: true });
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: false });
  assert.equal(s.teams[o].coins, 5400);
});

test('3 سرقات بس لكل فريق', () => {
  let s = begin();
  for (let i = 0; i < 3; i++) s.teams[0].steals = s.teams[1].steals = 0;
  s = toQuestion(s, 1, 200);
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: false });
  assert.equal(s.phase, 'result', 'ما فيه عرض سرقة لما تخلص السرقات');
});

test('مساعدة الخيارات: تطلع الخيارات والربح نصه، ومرة وحدة بس', () => {
  let s = begin();
  s = toQuestion(s, 1, 400);
  const t = s.answering;
  s = step(s, { type: 'life', kind: 'opts' });
  assert.equal(T.publicView(s).opts.length, 4);
  assert.equal(T.reduce(s, { type: 'life', kind: 'opts' }).ok, false);
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: true });
  assert.equal(s.teams[t].coins, 5200, 'مع الخيارات تاخذون نص المزايدة');
});

test('الاتصال والبحث يزيدون الوقت 30 ثانية', () => {
  let s = begin();
  s = toQuestion(s, 1, 200, 0);
  s = step(s, { type: 'life', kind: 'call', now: 5000 });
  assert.equal(s.deadline, 20000 + 30000);
  s = step(s, { type: 'life', kind: 'search', now: 6000 });
  assert.equal(s.deadline, 80000);
});

test('اللعبة تخلص بعد 15 سؤال', () => {
  let s = begin();
  for (let i = 0; i < 15 && s.phase !== 'over'; i++) {
    const lvl = [1, 2, 3].find(l => s.board.some(c => !c.cards[l - 1].used));
    s = toQuestion(s, lvl, T.DEFAULTS.min[lvl - 1]);
    s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: i % 2 === 0 });
    if (s.phase === 'stealOffer') s = step(s, { type: 'steal', yes: false });
    s = step(s, { type: 'next' });
  }
  assert.equal(s.phase, 'over'); assert.ok(s.stats.boldest);
});

test('اللعبة تخلص لو فريق أفلس', () => {
  let s = begin();
  s.teams[s.turn].coins = 300;
  const t = s.turn;
  s = toQuestion(s, 1, 300);
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: false });
  assert.equal(s.teams[t].coins, 0);
  if (s.phase === 'stealOffer') s = step(s, { type: 'steal', yes: false });
  s = step(s, { type: 'next' });
  assert.equal(s.phase, 'over'); assert.equal(s.final, 1 - t);
});

test('المعروض لأجهزة الفرق ما فيه الجواب ولا الخيارات قبل وقتها', () => {
  let s = begin();
  s = toQuestion(s, 2, 400);
  const v = JSON.stringify(T.publicView(s));
  assert.ok(!v.includes(s.cur.a) || s.cur.q.includes(s.cur.a), 'الجواب مخفي');
  assert.equal(T.publicView(s).opts, undefined);
});

test('الحركات ما تغيّر الحالة القديمة', () => {
  const s = begin(); const copy = JSON.stringify(s);
  T.reduce(s, { type: 'pick', team: s.turn, col: 0, lvl: 1 });
  assert.equal(JSON.stringify(s), copy);
});

test('يقبل الجواب القصير باسم answer، ورقم الصح باسم a أو ai', () => {
  const c = T.normalize({ q: 'س؟', opts: ['أ', 'ب', 'ج', 'د'], a: 2, answer: 'جيم', lvl: 2 }, 'x', 0, 1);
  assert.equal(c.ai, 2); assert.equal(c.a, 'جيم'); assert.equal(c.lvl, 2);
});

test('بعد «خيارات» الهوست يضغط اختيار الفريق، والحكم تلقائي', () => {
  let s = begin();
  s = toQuestion(s, 1, 400);
  const t = s.answering;
  assert.equal(T.reduce(s, { type: 'choose', k: 0 }).ok, false, 'لازم الخيارات تطلع أول');
  s = step(s, { type: 'life', kind: 'opts' });
  const right = step(s, { type: 'choose', k: s.cur.ai });
  assert.equal(right.phase, 'result'); assert.equal(right.teams[t].coins, 5200);
  const wrong = step(s, { type: 'choose', k: (s.cur.ai + 1) % 4 });
  assert.ok(['stealOffer', 'result'].includes(wrong.phase)); assert.equal(wrong.teams[t].coins, 4600);
  assert.equal(wrong.picked, (s.cur.ai + 1) % 4);
});

test('البطاقة الملعوبة تحفظ مين لعبها ونتيجتها', () => {
  let s = begin();
  s = toQuestion(s, 2, 400);
  const t = s.answering, col = s.cur.col;
  s = step(s, { type: 'reveal' }); s = step(s, { type: 'judge', right: true }); s = step(s, { type: 'next' });
  const v = T.publicView(s).board[col];
  assert.equal(v.used[1], true); assert.deepEqual(v.res[1], { team: t, delta: 400, steal: false, bidder: t });
});

test('أقصى مزايدة = الأقل بين رصيدك ورصيد خصمك', () => {
  let s = begin('open');
  s.teams[1 - s.turn].coins = 700; s.teams[s.turn].coins = 9300;
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 1 });
  assert.equal(T.capFor(s, s.turn), 700);
  assert.equal(T.reduce(s, { type: 'raise', team: s.turn, inc: 1000 }).ok, false);
  s = step(s, { type: 'raise', team: s.turn, inc: 500, now: 0 });
  assert.equal(T.reduce(s, { type: 'raise', team: 1 - s.turn, inc: 500 }).ok, false, 'الخصم ما عنده أكثر من 700');
});

test('مجموع الفلوس يبقى 10,000 طول اللعبة', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    let s = begin(seed % 2 ? 'open' : 'secret', seed), n = 0;
    while (s.phase !== 'over' && n++ < 40) {
      const lvl = [1, 2, 3].find(l => s.board.some(c => !c.cards[l - 1].used));
      const cap = Math.min(s.teams[0].coins, s.teams[1].coins);
      s = toQuestion(s, lvl, Math.min(cap, 300 + n * 137 % 1500));
      if (n % 4 === 0 && s.teams[s.answering].life.opts) { s = step(s, { type: 'life', kind: 'opts' }); s = step(s, { type: 'choose', k: (s.cur.ai + n) % 4 }); }
      else s = step(s, { type: 'judge', right: n % 3 === 0 });
      if (s.phase === 'stealOffer') { s = step(s, { type: 'steal', yes: n % 2 === 0 }); if (s.phase === 'question') s = step(s, { type: 'judge', right: n % 5 === 0 }); }
      assert.equal(s.teams[0].coins + s.teams[1].coins, 10000, 'المجموع تغيّر');
      assert.ok(s.teams.every(t => t.coins >= 0));
      s = step(s, { type: 'next' });
    }
    assert.equal(s.phase, 'over');
  }
});

test('الجواب ما ينكشف للأجهزة قبل ما يخلص السؤال (ولا وقت السرقة)', () => {
  let s = begin();
  s = toQuestion(s, 1, 300);
  const ans = s.cur.a, hidden = st => !JSON.stringify(T.publicView(st)).includes('"answer"');
  assert.ok(hidden(s));
  s = step(s, { type: 'judge', right: false }); // الهوست يحكم بدون كشف
  assert.equal(s.phase, 'stealOffer'); assert.ok(hidden(s));
  s = step(s, { type: 'steal', yes: true }); assert.ok(hidden(s));
  s = step(s, { type: 'reveal' }); assert.ok(hidden(s), 'خلص الوقت ما يكشف الجواب');
  s = step(s, { type: 'judge', right: false });
  assert.equal(s.phase, 'result'); assert.equal(T.publicView(s).answer, ans);
});

test('جهاز الفريق يختار من الخيارات، والفريق الثاني ما يقدر', () => {
  let s = begin();
  s = toQuestion(s, 1, 300);
  const t = s.answering;
  s = step(s, { type: 'life', team: t, kind: 'opts' });
  assert.equal(T.reduce(s, { type: 'choose', team: 1 - t, k: s.cur.ai }).ok, false);
  const r = step(s, { type: 'choose', team: t, k: s.cur.ai });
  assert.equal(r.phase, 'result'); assert.equal(r.teams[t].coins, 5150);
});

test('فريقين ولا واحد ضد واحد: الولد والبنت في واحد ضد واحد بس', () => {
  let s = T.create();
  assert.deepEqual(s.teams.map(t => t.form), ['group', 'group']);
  assert.equal(T.reduce(s, { type: 'configure', forms: ['m', 'f'] }).ok, false, 'ما ينفع في الفرق');
  s = step(s, { type: 'configure', mode: 'solo' });
  assert.deepEqual(s.teams.map(t => t.form), ['m', 'm']);
  s = step(s, { type: 'configure', forms: ['m', 'f'] });
  assert.equal(T.publicView(s).teams[1].form, 'f');
  assert.equal(T.reduce(s, { type: 'configure', forms: ['x', 'f'] }).ok, false);
  s = step(s, { type: 'configure', mode: 'teams' });
  assert.deepEqual(s.teams.map(t => t.form), ['group', 'group']);
});

/* ---------- الكروت ---------- */
const withCards = (c0, c1, mode = 'secret', seed = 5) => {
  let s = T.create({ seed });
  s = step(s, { type: 'configure', devices: 3, bidMode: mode, cards: [c0, c1] });
  return step(s, { type: 'start', bank: BANK, cats: CATS, seed });
};
const total = s => s.teams[0].coins + s.teams[1].coins;
// يوصل للسؤال في السوم السري: صاحب الدور يسوم amount، والخصم أقل شي
function secretTo(s, lvl, amount, now = 0) {
  s = step(s, { type: 'pick', team: s.turn, col: s.board.findIndex(c => !c.cards[lvl - 1].used), lvl, now });
  s = step(s, { type: 'secret', team: s.turn, amount, now });
  return step(s, { type: 'secret', team: 1 - s.turn, amount: T.DEFAULTS.min[lvl - 1], now });
}

test('الكروت: 3 مختلفة أو بدون، و«اكشف ورقك» للسوم السري بس', () => {
  const s = T.create();
  assert.equal(T.reduce(s, { type: 'configure', cards: [['throw', 'rush'], []] }).ok, false);
  assert.equal(T.reduce(s, { type: 'configure', cards: [['throw', 'throw', 'rush'], []] }).ok, false);
  assert.equal(T.reduce(s, { type: 'configure', cards: [['throw', 'x', 'rush'], []] }).ok, false);
  let o = step(s, { type: 'configure', bidMode: 'open', cards: [['expose', 'rush', 'throw'], []] });
  assert.equal(T.reduce(o, { type: 'start', bank: BANK, cats: CATS }).ok, false);
});

test('«البسها»: السؤال ينرمى بنفس المبلغ، وما ينرمى مرة ثانية ولا فيه سرقة', () => {
  let s = withCards(['throw', 'rush', 'cancel'], ['throw', 'rush', 'cancel']);
  s = secretTo(s, 2, 1000); s = step(s, { type: 'toQuestion', now: 0 });
  const a = s.answering, o = 1 - a;
  assert.equal(T.reduce(s, { type: 'card', team: o, card: 'throw', now: 1000 }).ok, false, 'بس اللي يجاوب يرمي');
  s = step(s, { type: 'card', team: a, card: 'throw', now: 1000 });
  assert.equal(s.answering, o); assert.equal(s.stake, 1000); assert.equal(s.deadline, 1000 + 25000);
  assert.equal(T.reduce(s, { type: 'card', team: o, card: 'throw', now: 2000 }).ok, false, 'ما ينرمى مرة ثانية');
  const before = s.teams.map(t => t.coins);
  s = step(s, { type: 'judge', right: false, now: 3000 });
  assert.equal(s.phase, 'result', 'بدون سرقة');
  assert.equal(s.teams[o].coins, before[o] - 1000); assert.equal(s.teams[a].coins, before[a] + 1000);
  assert.equal(s.teams[a].cards.throw, false); assert.equal(total(s), 10000);
});

test('«اخلص علينا»: الوقت الباقي للخصم ينقص للنص، ولا تلعبه على نفسك', () => {
  let s = withCards(['rush', 'throw', 'cancel'], ['rush', 'throw', 'cancel']);
  s = secretTo(s, 1, 500); s = step(s, { type: 'toQuestion', now: 0 });
  const a = s.answering, o = 1 - a;
  assert.equal(T.reduce(s, { type: 'card', team: a, card: 'rush', now: 0 }).ok, false);
  s = step(s, { type: 'card', team: o, card: 'rush', now: 4000 });
  assert.equal(s.deadline, 4000 + 8000, '16 ثانية باقية صارت 8');
});

test('«العب غيرها»: يلغي الكرت خلال 5 ثواني بس، والكرتين يروحون', () => {
  // نخلي الفريق 0 هو اللي يجاوب
  let q = T.create({ seed: 9 });
  q = step(q, { type: 'configure', devices: 3, bidMode: 'secret', cards: [['throw', 'rush', 'double'], ['cancel', 'rush', 'double']] });
  q = step(q, { type: 'start', bank: BANK, cats: CATS, seed: 9 });
  q = step(q, { type: 'pick', team: q.turn, col: 0, lvl: 1 });
  q = step(q, { type: 'secret', team: 0, amount: 900 }); q = step(q, { type: 'secret', team: 1, amount: 200 });
  q = step(q, { type: 'toQuestion', now: 0 });
  assert.equal(q.answering, 0);
  const thrown = step(q, { type: 'card', team: 0, card: 'throw', now: 2000 });
  assert.equal(T.reduce(thrown, { type: 'card', team: 1, card: 'cancel', now: 7000 }).ok, false, 'بعد 5 ثواني متأخر');
  assert.equal(T.reduce(thrown, { type: 'card', team: 0, card: 'cancel', now: 3000 }).ok, false, 'اللي لعب الكرت ما يلغيه');
  const back = step(thrown, { type: 'card', team: 1, card: 'cancel', now: 4000 });
  assert.equal(back.answering, 0); assert.equal(back.thrown, false);
  assert.equal(back.deadline, q.deadline + 2000, 'العداد يرجع مكانه');
  assert.equal(back.teams[0].cards.throw, false); assert.equal(back.teams[1].cards.cancel, false);
  assert.equal(back.undo, null);
  assert.equal(T.reduce(back, { type: 'card', team: 0, card: 'throw', now: 5000 }).ok, false, 'الكرت راح');
  // حركة ثانية تقفل نافذة الإلغاء
  const judged = step(thrown, { type: 'judge', right: true, now: 3000 });
  assert.equal(judged.undo, null);
});

test('«عليّ وعلى أعدائي»: يضاعف الربح والخسارة، وما يتعدى رصيد الطرفين', () => {
  let s = withCards(['double', 'rush', 'cancel'], ['double', 'rush', 'cancel']);
  s = secretTo(s, 3, 3000);
  const t = s.top.team;
  assert.equal(T.reduce(s, { type: 'card', team: 1 - t, card: 'double', now: 0 }).ok, false, 'بس اللي رسا عليه');
  s = step(s, { type: 'card', team: t, card: 'double', now: 0 });
  assert.equal(T.reduce(s, { type: 'toQuestion', now: 1000 }).ok, false, 'ننتظر نافذة الإلغاء');
  s = step(s, { type: 'toQuestion', now: 6000 });
  assert.equal(s.stake, 5000, '3000 × 2 = 6000 بس الحد رصيد الطرفين 5000');
  s = step(s, { type: 'judge', right: true, now: 7000 });
  assert.deepEqual(s.teams.map(x => x.coins).sort(), [0, 10000]);
  assert.equal(s.phase, 'result');
});

test('«عليّ وعلى أعدائي» في السوم العلني: يوقف قبل السؤال لو عند اللي رسا عليه', () => {
  let s = withCards(['double', 'rush', 'cancel'], ['throw', 'rush', 'cancel'], 'open');
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 1, now: 0 });
  s = step(s, { type: 'raise', team: 0, inc: 400, now: 0 });
  s = step(s, { type: 'pass', team: 1, now: 0 });
  assert.equal(s.phase, 'reveal');
  s = step(s, { type: 'card', team: 0, card: 'double', now: 0 });
  s = step(s, { type: 'toQuestion', now: 6000 });
  assert.equal(s.stake, 800);
  let n = withCards(['throw', 'rush', 'cancel'], ['throw', 'rush', 'cancel'], 'open');
  n = step(n, { type: 'pick', team: n.turn, col: 0, lvl: 1 }); n = step(n, { type: 'raise', team: 0, inc: 400 }); n = step(n, { type: 'pass', team: 1 });
  assert.equal(n.phase, 'question', 'بدون الكرت يروح للسؤال على طول');
});

test('«اكشف ورقك»: الخصم يسوم أول وسومته تنكشف، وبعدين أنت', () => {
  let s = withCards(['expose', 'rush', 'cancel'], ['throw', 'rush', 'cancel']);
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 2 });
  s = step(s, { type: 'card', team: 0, card: 'expose', now: 0 });
  assert.equal(T.reduce(s, { type: 'secret', team: 0, amount: 800 }).ok, false, 'ننتظر الخصم');
  s = step(s, { type: 'secret', team: 1, amount: 1300 });
  assert.equal(T.publicView(s).shown, 1300);
  s = step(s, { type: 'secret', team: 0, amount: 1400 });
  assert.equal(s.top.team, 0);
  assert.equal(T.reduce(withCards(['expose', 'rush', 'cancel'], [], 'secret'), { type: 'card', team: 0, card: 'expose' }).ok, false, 'بس وقت السوم');
});

test('«طاح فيها»: اللغم مخفي، والخصم لو أخذه وغلط يخسر الضعف', () => {
  let s = withCards(['mine', 'rush', 'cancel'], ['throw', 'rush', 'cancel']);
  assert.equal(s.phase, 'mines');
  assert.equal(T.reduce(s, { type: 'mine', team: 1, col: 0, lvl: 2 }).ok, false, 'بس اللي عنده الكرت');
  s = step(s, { type: 'mine', team: 0, col: 0, lvl: 2 });
  assert.equal(s.phase, 'board');
  const v = JSON.stringify(T.publicView(s));
  assert.ok(!v.includes('mines') && !v.includes('"col":0,"lvl":2'), 'مكان اللغم ما ينرسل للأجهزة');
  s = step(s, { type: 'pick', team: s.turn, col: 0, lvl: 2 });
  s = step(s, { type: 'secret', team: 1, amount: 1000 }); s = step(s, { type: 'secret', team: 0, amount: 400 });
  s = step(s, { type: 'toQuestion', now: 0 });
  assert.equal(s.answering, 1);
  s = step(s, { type: 'judge', right: false, now: 1000 });
  assert.equal(s.last.mine, true); assert.equal(s.last.moved, 2000);
  assert.deepEqual(s.teams.map(x => x.coins), [7000, 3000]);
  assert.equal(total(s), 10000);
});

test('«طاح فيها» مع «عليّ وعلى أعدائي»: الضعف مرتين بس محدود برصيد الطرفين', () => {
  let s = withCards(['mine', 'rush', 'cancel'], ['double', 'rush', 'cancel']);
  s = step(s, { type: 'mine', team: 0, col: 1, lvl: 3 });
  s = step(s, { type: 'pick', team: s.turn, col: 1, lvl: 3 });
  s = step(s, { type: 'secret', team: 1, amount: 2000 }); s = step(s, { type: 'secret', team: 0, amount: 600 });
  s = step(s, { type: 'card', team: 1, card: 'double', now: 0 });
  s = step(s, { type: 'toQuestion', now: 6000 });
  assert.equal(s.stake, 4000);
  s = step(s, { type: 'judge', right: false, now: 7000 });
  assert.equal(s.last.moved, 5000, '4000 × 2 = 8000 بس الحد 5000');
  assert.deepEqual(s.teams.map(x => x.coins), [10000, 0]); assert.equal(s.phase, 'result');
});

test('اللغم ما يضر صاحبه، والكروت ترجع في اللعبة الجديدة', () => {
  let s = withCards(['mine', 'rush', 'cancel'], ['throw', 'rush', 'cancel']);
  s = step(s, { type: 'mine', team: 0, col: 2, lvl: 1 });
  s = step(s, { type: 'pick', team: s.turn, col: 2, lvl: 1 });
  s = step(s, { type: 'secret', team: 0, amount: 500 }); s = step(s, { type: 'secret', team: 1, amount: 200 });
  s = step(s, { type: 'toQuestion', now: 0 }); s = step(s, { type: 'judge', right: false, now: 1 });
  assert.equal(s.last.mine, false); assert.equal(s.last.moved, 500);
  const r = step(s, { type: 'reset' });
  assert.equal(r.teams[0].cards.mine, true);
});

test('مباريات كاملة عشوائية بالكروت: المجموع يبقى 10,000', () => {
  for (let g = 0; g < 8; g++) {
    let s = withCards(['throw', 'rush', 'double'], ['cancel', 'mine', 'double'], 'secret', 20 + g), now = 0;
    for (let i = 0; i < 40 && s.phase !== 'over'; i++) {
      now += 1000;
      const tryA = a => { const r = T.reduce(s, Object.assign({ now }, a)); if (r.ok) s = r.state; return r.ok; };
      if (s.phase === 'mines') { tryA({ type: 'mine', team: 1, col: g % 5, lvl: 1 + (g % 3) }); continue; }
      if (s.phase === 'board') { const col = s.board.findIndex(c => c.cards.some(k => !k.used)); tryA({ type: 'pick', team: s.turn, col, lvl: 1 + s.board[col].cards.findIndex(k => !k.used) }); continue; }
      if (s.phase === 'bid') { [0, 1].forEach(t => tryA({ type: 'secret', team: t, amount: Math.min(T.capFor(s, t), (t + 1) * 700) })); continue; }
      if (s.phase === 'reveal') { tryA({ type: 'card', team: s.top.team, card: 'double' }); now += 6000; tryA({ type: 'toQuestion' }); continue; }
      if (s.phase === 'question') { tryA({ type: 'card', team: s.answering, card: 'throw' }); tryA({ type: 'card', team: 1 - s.answering, card: 'cancel' }); tryA({ type: 'card', team: 1 - s.answering, card: 'rush' }); tryA({ type: 'judge', right: (i + g) % 3 === 0 }); continue; }
      if (s.phase === 'stealOffer') { tryA({ type: 'steal', yes: i % 2 === 0 }); continue; }
      if (s.phase === 'result') tryA({ type: 'next' });
      assert.equal(total(s), 10000);
      assert.ok(s.teams.every(t => t.coins >= 0));
    }
    assert.equal(total(s), 10000);
  }
});
