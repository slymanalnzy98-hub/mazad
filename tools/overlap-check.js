// فحص التزاحم: يمر على كل شاشات التجربة ويطلع العناصر اللي تطلع برا الشاشة أو تركب على بعض.
// التشغيل: افتح trial.html في المتصفح والصق الملف في الكونسول (أو حمّله بـ <script>)، والنتيجة ترجع نص.
(async () => {
  const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(st);
  const chk = name => {
    const tv = document.getElementById('tv').getBoundingClientRect();
    const sel = '.team,.mid,.say,.chip,.q,.opt,.help,.hb,.pcardbtn,.played,.call,.bid,.timer,.stake,.res,.flow,.flip,.winner,.stat,.colh,.board>.pcard,.catb,.tray,.choice,.names input,.sex,.cpc,.cpname,.stealbar,.mute,.foot,.err:not(:empty),.seat,.qr,.code';
    const R = [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => ({ e, r: e.getBoundingClientRect() })).filter(o => o.r.width > 0 && o.r.height > 0);
    const t = e => (e.textContent || '').trim().slice(0, 12);
    const out = R.filter(o => o.r.left < tv.left - 1 || o.r.right > tv.right + 1 || o.r.top < tv.top - 1 || o.r.bottom > tv.bottom + 1).map(o => o.e.className.split(' ')[0] + ':' + t(o.e));
    const ov = [];
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (x > 3 && y > 3) ov.push(a.e.className.split(' ')[0] + '|' + t(a.e) + ' X ' + b.e.className.split(' ')[0] + '|' + t(b.e));
    }
    return name + (out.length || ov.length ? ': out=' + JSON.stringify(out) + ' ov=' + JSON.stringify(ov.slice(0, 6)) : ': ok');
  };
  const res = [], cats = Trial.playableCats(BANK).slice(0, 5);
  const fresh = (mode, cards) => { stop(); setup = { step: 'cats', cats: [] }; S = Trial.create({ seed: 7 }); P = {}; lastKey = ''; dispatch0({ type: 'configure', devices: 1, bidMode: mode, cards }); setup.cats = cats; };
  const quiet = () => { clearTimeout(A); A = null; };
  fresh('open', [['throw', 'rush', 'cancel'], ['throw', 'rush', 'cancel']]); setup.step = 'home'; render(); res.push(chk('home'));
  setup.step = 'cats'; render(); res.push(chk('cats'));
  dispatch0({ type: 'configure', mode: 'solo', forms: ['m', 'f'] }); setup.step = 'mode'; render(); res.push(chk('mode-solo'));
  setup.step = 'cards'; setup.picks = [['throw', 'mine', 'double'], ['rush', 'cancel', 'throw']]; render(); res.push(chk('cards'));
  fresh('open', [['throw', 'rush', 'cancel'], ['throw', 'rush', 'cancel']]); dispatch({ type: 'start', bank: BANK, cats, seed: 7 }); res.push(chk('board'));
  dispatch({ type: 'pick', col: 0, lvl: 2 }); dispatch({ type: 'raise', team: S.turn, inc: 500 }); res.push(chk('openbid'));
  dispatch({ type: 'pass', team: 1 - S.turn }); res.push(chk('question'));
  dispatch({ type: 'card', team: S.answering, card: 'throw' }); res.push(chk('question-thrown'));
  dispatch({ type: 'life', kind: 'opts' }); res.push(chk('opts'));
  fresh('secret', [['mine', 'expose', 'double'], ['cancel', 'rush', 'throw']]); dispatch({ type: 'start', bank: BANK, cats, seed: 7 }); res.push(chk('mines'));
  dispatch({ type: 'mine', team: 0, col: 1, lvl: 1 }); dispatch({ type: 'pick', col: 0, lvl: 1 }); dispatch({ type: 'card', team: 0, card: 'expose' }); res.push(chk('secret-expose'));
  dispatch({ type: 'secret', team: 1, amount: 300 }); dispatch({ type: 'secret', team: 0, amount: 900 }); quiet(); res.push(chk('reveal'));
  dispatch({ type: 'card', team: 0, card: 'double' }); quiet(); res.push(chk('reveal-double'));
  S.undo.until = 0; dispatch({ type: 'toQuestion' }); dispatch({ type: 'judge', right: false }); res.push(chk('steal'));
  dispatch({ type: 'steal', yes: true }); res.push(chk('steal-q'));
  dispatch({ type: 'judge', right: true }); res.push(chk('result'));
  for (let i = 0; i < 60 && S.phase !== 'over'; i++) {
    if (S.phase === 'result') dispatch({ type: 'next' });
    else if (S.phase === 'board') { const col = S.board.findIndex(c => c.cards.some(k => !k.used)); dispatch({ type: 'pick', col, lvl: S.board[col].cards.findIndex(k => !k.used) + 1 }); }
    else if (S.phase === 'bid') { dispatch({ type: 'secret', team: 0, amount: Math.min(Trial.capFor(S, 0), 3000) }); dispatch({ type: 'secret', team: 1, amount: Math.min(Trial.capFor(S, 1), 600) }); }
    else if (S.phase === 'reveal') { S.undo = null; dispatch({ type: 'toQuestion' }); }
    else if (S.phase === 'question') dispatch({ type: 'judge', right: i % 3 === 0 });
    else if (S.phase === 'stealOffer') dispatch({ type: 'steal', yes: false });
  }
  quiet(); res.push(chk('over'));
  st.remove();
  window.overlapReport = innerWidth + 'x' + innerHeight + '\n' + res.join('\n');
  return window.overlapReport;
})();
