// صوت الدلّال: مدير واحد يشغّل التسجيلات بالترتيب، بمفتاح = رقم الجملة + الصيغة.
// الجمل الثابتة: assets/voice/7.mp3 · الجمل اللي تتغيّر: assets/voice/24-group.mp3 و 24-m.mp3 و 24-f.mp3
// لو الملف مو موجود يسكت بدون خطأ، فاللعبة تشتغل قبل ما تنسجّل الأصوات.
(function (root) {
  const DIR = 'assets/voice/', EXT = '.mp3';
  const missing = new Set(), cache = new Map(), queue = [];
  let busy = false, current = null, enabled = () => true;

  // المفتاح: «7» للثابتة، و«24-f» للي تتغيّر حسب اللاعب
  function key(n, form) {
    const Wd = root.Words || (typeof globalThis !== 'undefined' && globalThis.Words), forms = Wd && Wd.FORMS;
    return forms && forms[n] ? n + '-' + (form === 'm' || form === 'f' ? form : 'group') : String(n);
  }
  function audio(k) {
    if (!cache.has(k)) { const a = new Audio(DIR + k + EXT); a.preload = 'auto'; a.addEventListener('error', () => missing.add(k)); cache.set(k, a); }
    return cache.get(k);
  }
  function next() {
    if (busy || !queue.length) return;
    const k = queue.shift();
    if (missing.has(k) || !enabled()) return next();
    const a = audio(k); let fin = false;
    busy = true; current = a;
    // ممكن ينادى مرتين (خطأ التحميل + رفض التشغيل)، فنخليه يشتغل مرة وحدة
    const done = () => { if (fin) return; fin = true; a.onended = a.onerror = null; if (current === a) current = null; busy = false; next(); };
    a.onended = done; a.onerror = () => { missing.add(k); done(); };
    try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(done); } catch (e) { done(); }
  }
  // say(24, 'f') يضيف الجملة للطابور. cut: true يقطع اللي شغّال ويبدأ فوراً
  function say(n, form, opts) {
    const k = key(n, form);
    if (missing.has(k)) return k;
    if (opts && opts.cut) { queue.length = 0; if (current) { try { current.pause(); } catch (e) {} current.onended && current.onended(); } }
    if (queue.length < 4) queue.push(k);
    next();
    return k;
  }
  function stop() { queue.length = 0; if (current) { try { current.pause(); } catch (e) {} } busy = false; current = null; }
  // يحمّل الملفات مسبقاً عشان ما يتأخر الصوت (الناقص ينحفظ ويتجاهل)
  function preload(list) { (list || []).forEach(([n, form]) => audio(key(n, form))); }
  root.Voice = { key, say, stop, preload, setEnabled: fn => { enabled = fn; }, missing };
  if (typeof module === 'object' && module.exports) module.exports = root.Voice;
})(typeof self !== 'undefined' ? self : this);
