// (a page to look at the buttons on phone-sized frames; not part of the game, taken out again before merging)
const q = new URLSearchParams(location.search), out = document.getElementById('out');
const frames = (q.get('f') || '402x714').split(',').map((s) => { const [size, st = 0, sr = 0, sb = 0] = s.split('_'); const [w, h] = size.split('x').map(Number); return { w, h, st, sr, sb }; });
const states = (q.get('s') || 'hook-on.acts-min').split(',');
(async () => {
  const html = await (await fetch('/')).text();
  for (const f of frames) for (const s of states) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,.screen,#fade,#show,link[rel=modulepreload]').forEach((e) => e.remove());
    const body = s.split('.').filter(Boolean); doc.body.className = body.join(' ');
    const $ = (id) => doc.getElementById(id), set = (id, t) => { const e = $(id); if (e) e.textContent = t; };
    set('clock', '11:46 PM'); set('lvl', 'LV.32'); set('xptxt', '8679 / 16375 XP'); set('area', '50.15 KM²'); set('placeName', 'Badger Mosswood'); set('placeBiome', 'Jungle'); set('toastT', '레벨이 올랐어요'); set('toastX', '이제 새 물건을 만들 수 있어요');
    if (body.includes('t')) $('toast').classList.add('on');
    if (!body.includes('nohook')) $('hookBtn').hidden = !body.includes('hook-on'); else $('hookBtn').hidden = true;
    $('hookBtn').classList.add('ready');
    const c = $('ctxBtn'); if (c) { c.hidden = false; c.textContent = '나무 베기'; } const a = $('ctxAlt'); if (a && body.includes('alt')) { a.hidden = false; a.textContent = '일어나기'; }
    for (const m of ['rideMenu', 'emoteMenu', 'travelMenu']) if (body.includes(m)) { $(m).hidden = false; if (!$(m).children.length || m === 'travelMenu') $(m).innerHTML = Array.from({ length: 7 }, (_, i) => `<button class="mi"><b>고르기 ${i + 1}</b><small>설명 한 줄</small></button>`).join(''); }
    for (const [id, t] of [['jumpBtn', '점프'], ['runBtn', '달리기'], ['campBtn', '만들기'], ['emoteBtn', '감정'], ['rideBtn', '탈것'], ['travelBtn', '이동']]) set(id, t);
    const st = doc.createElement('style'); st.textContent = `:root{--st:${f.st}px!important;--sr:${f.sr}px!important;--sb:${f.sb}px!important} body{background:#26302a!important} #radioBtn,#bagBtn{display:grid!important}`; doc.head.append(st);
    doc.querySelectorAll('link[href]').forEach((l) => { l.href = new URL(l.getAttribute('href'), location.origin).href; });
    const i = document.createElement('iframe'); i.width = f.w; i.height = f.h; i.style.border = 0; i.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
    const box = document.createElement('div'); box.style.cssText = `width:${f.w}px;color:#fff;font:12px sans-serif`; box.append(`${f.w}×${f.h} ${s}`, i); document.getElementById('w').append(box);
    i.onload = () => setTimeout(() => {
      const d = i.contentDocument, r = (id) => { const e = d.getElementById(id); if (!e) return ''; const b = e.getBoundingClientRect(), cs = i.contentWindow.getComputedStyle(e); return b.width && cs.visibility !== 'hidden' ? `${id} ${[b.left, b.top, b.right, b.bottom].map((v) => Math.round(v)).join(',')}` : ''; };
      out.textContent += `${f.w}×${f.h} ${s}: ${['stats', 'bagBtn', 'radioBtn', 'place', 'toast', 'ctxBtn', 'ctxAlt', 'jumpBtn', 'runBtn', 'hookBtn', 'actFold', 'campBtn', 'emoteBtn', 'rideBtn', 'travelBtn', 'rideMenu', 'emoteMenu', 'travelMenu'].map(r).filter(Boolean).join(' · ')}\n`;
    }, 1500);
  }
})();
