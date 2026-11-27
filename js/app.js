const sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const q = n => new URLSearchParams(location.search).get(n);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KINDS = [["tram","Трамвай"],["troll","Троллейбус"],["metro","Метрополитен"],["monorail","Монорельс"],["funicular","Фуникулёр"],["glt","Транслор"],["agt","Мувер (АТН)"],["maglev","Маглев"],["ebus","Электробус"]];
const kindName = k => (KINDS.find(x => x[0] === k) || ["","Прочее"])[1];
const VSTATUS = { operating:"Эксплуатируется", never:"Не был в эксплуатации в этом городе", stopped:"Не эксплуатируется", withdrawn:"Выведен из эксплуатации / ожидание исключения", scrapped:"Списан", unknown:"Местонахождение и судьба неизвестны", modernized:"КВР/модернизация (смена модели)", renumbered:"Перенумерован/передан в пределах города", transferred:"Передан в другой город", plate:"Смена госномера (в пределах предприятия)" };
const PSTATUS = { queue:"В очереди", held:"Задержано", published:"Опубликовано", conditional:"Опубликовано условно", rejected:"Отклонено" };
const MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const WD = ["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];
let SESSION = null, PROFILE = null;

function fmtDT(ts){ if(!ts) return ""; const d=new Date(ts); const p=n=>String(n).padStart(2,"0"); return `${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; }
function fmtD(ts){ return fmtDT(ts).slice(0,10); }
function shotText(y,m,d){ if(!y) return ""; if(m&&d){ const dt=new Date(y,m-1,d); return `${d} ${MONTHS[m-1]} ${y} г., ${WD[dt.getDay()]}`; } if(m) return `${MONTHS[m-1][0].toUpperCase()+MONTHS[m-1].slice(1)} ${y} г.`; return `${y} г.`; }
function flash(msg, err){ const el=$("#flash"); if(el) el.innerHTML=`<div class="flash${err?" err":""}">${esc(msg)}</div>`; else alert(msg); }
function statusBadge(s){ return `<span class="status ${s}">${PSTATUS[s]||s}</span>`; }
function roleBadge(r){ return r==="owner"?" 👑":r==="admin"?" ⭐":r==="photomod"?" 📷":""; }

async function initAuth(){
  const { data } = await sb.auth.getSession();
  SESSION = data.session;
  if (SESSION) { const { data: p } = await sb.from("profiles").select("*").eq("id", SESSION.user.id).single(); PROFILE = p; }
  renderUserbox();
}
const isStaff = () => PROFILE && ["owner","admin"].includes(PROFILE.role);
const canMod  = () => PROFILE && ["owner","admin","photomod"].includes(PROFILE.role);

function renderUserbox(){
  const el = $("#userbox"); if(!el) return;
  el.innerHTML = PROFILE
    ? `<a href="author.html?id=${PROFILE.id}"><b>${esc(PROFILE.username)}</b></a>${roleBadge(PROFILE.role)} · <a href="lk.html">Личный кабинет</a> · <a href="upload.html">Загрузить фото</a>${canMod()?` · <a href="queue.html">Очередь</a>`:""}${isStaff()?` · <a href="citymod.html">Модерация городов</a>`:""} · <a href="#" id="logout">Выход</a>`
    : `<a href="login.html">Войти</a> · <a href="register.html">Регистрация</a>`;
  const lo = $("#logout"); if(lo) lo.onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.href="index.html"; };
}

function layout(){
  const kindsMenu = KINDS.map(([k,n]) => `<li><a href="models.html?t=${k}">${n}</a></li>`).join("");
  const citiesMenu = KINDS.map(([k,n]) => `<li><a href="country.html?t=${k}">${n}</a></li>`).join("");
  $("#hdr").innerHTML = `
  <div class="top">
    <a class="logo" href="index.html"><svg viewBox="0 0 46 34"><rect x="6" y="8" width="34" height="18" rx="3" fill="#039"/><rect x="9" y="11" width="7" height="6" fill="#fff"/><rect x="18" y="11" width="7" height="6" fill="#fff"/><rect x="27" y="11" width="7" height="6" fill="#fff"/><circle cx="13" cy="28" r="3" fill="#333"/><circle cx="33" cy="28" r="3" fill="#333"/><path d="M18 8 L23 2 L28 8" stroke="#039" fill="none" stroke-width="2"/></svg>OpenTransportTable</a>
    <div class="tagline">Городской электротранспорт<br>База данных / Фотогалерея</div>
    <div class="userbox" id="userbox"></div>
  </div>
  <ul class="menu">
    <li><a href="#">База вагонов и ТС ▾</a><ul>
      <li><a href="#">Модели ▸</a><ul>${kindsMenu}</ul></li>
      <li><a href="#">Города и системы ▸</a><ul>${citiesMenu}</ul></li>
      <li><a href="country.html">Страны и регионы</a></li>
      <li><a href="changes.html">Изменения в базе данных</a></li></ul></li>
    <li><a href="#">Дополнительно ▾</a><ul>
      <li><a href="news.html">Новости и хронология</a></li>
      <li><a href="gallery.html?misc=1">Разные фотогалереи</a></li>
      <li><a href="news.html?site=1">Новости сайта</a></li>
      <li><a href="admin.html">Редколлегия</a></li></ul></li>
    <li><a href="#">Обновления ▾</a><ul>
      <li><a href="update.html">Новые фотографии</a></li>
      <li><a href="top.html">Топ за 24 часа</a></li></ul></li>
    <li><a href="#">Помощь ▾</a><ul>
      <li><a href="rules.html">Правила сайта</a></li>
      <li><a href="rules.html?p=pub">Критерии отбора фотографий</a></li>
      <li><a href="rules.html?p=reasons">Замечания к фотографиям</a></li>
      <li><a href="rules.html?p=index">Как рассчитывается индекс загрузки</a></li></ul></li>
    <li><a href="#">Поиск ▾</a><ul>
      <li><a href="search.html?t=photos">Поиск фотографий</a></li>
      <li><a href="search.html?t=vehicles">Поиск ТС</a></li>
      <li><a href="search.html?t=comments">Поиск комментариев</a></li>
      <li><a href="search.html?t=authors">Поиск авторов</a></li></ul></li>
    <li><a href="upload.html">Загрузить фото</a></li>
  </ul>`;
  $("#ftr").innerHTML = `<div class="footer">
    <a href="index.html">Главная</a> · <a href="rules.html">Правила</a> · <a href="admin.html">Редколлегия</a> ·
    <a href="#" id="darktoggle">Тёмная тема</a><br>
    © OpenTransportTable и авторы материалов, 2026. Использование фотографий и иных материалов, опубликованных на сайте, допускается только с разрешения их авторов.</div>`;
  if (localStorage.getItem("ott-dark") === "1") document.body.classList.add("dark");
  $("#darktoggle").onclick = e => { e.preventDefault(); document.body.classList.toggle("dark"); localStorage.setItem("ott-dark", document.body.classList.contains("dark") ? "1" : "0"); };
}

// ---------- общие рендеры ----------
function photoCap(p){
  const binds = (p.photo_vehicles || []).sort((a,b)=>a.position-b.position);
  const main = binds.find(b=>b.bind==="main") || binds[0];
  if (p.galleries) return `${esc(p.cities?.name||"")} — ${esc(p.galleries.title)}`;
  if (!main?.vehicles) return esc(p.cities?.name||"");
  const v = main.vehicles;
  return `<b>${esc(p.cities?.name||"")}</b>, ${esc(v.models?.name||"")} № <b>${esc(v.number)}</b>${p.route?` — маршрут <b>${esc(p.route)}</b>`:""}`;
}
function thumb(p, extra){
  return `<div class="thumb"><a href="photo.html?id=${p.id}"><img loading="lazy" decoding="async" src="${esc(p.url_thumb)}" alt=""></a>
  <div class="cap">${photoCap(p)}</div>
  ${p.place?`<div>${esc(p.place)}</div>`:""}<div>${esc(p.shot_date||"")}</div>
  <div>Автор: <a href="author.html?id=${p.author_id}">${esc(p.profiles?.username||"")}</a></div>
  <div class="counters small">👁 ${p.views||0} · 💬 ${p.comments_count||0}${p.rating?` · <span class="rate${p.rating<0?" neg":""}">${p.rating>0?"+":""}${p.rating}</span>`:""}${extra||""}</div></div>`;
}
const PHOTO_SELECT = "*, cities(name), profiles(username), galleries(title), photo_vehicles(bind,position,vehicles(id,number,models(name),depots(name)))";
function pager(total, page, size, base){
  const pages = Math.max(1, Math.ceil(total/size)); if(pages<=1) return "";
  let h = `<div class="pager">`;
  const link = p => p===page ? `<b>${p}</b>` : `<a href="${base}&page=${p}">${p}</a>`;
  h += link(1); if(page>3) h+=" … ";
  for(let p=Math.max(2,page-1); p<=Math.min(pages-1,page+1); p++) h+=link(p);
  if(page<pages-2) h+=" … "; if(pages>1) h+=link(pages);
  return h+"</div>";
}
async function loadComments(photoId, mount){
  const { data } = await sb.from("comments").select("*, profiles(username,city_id,role), cities:profiles!comments_author_id_fkey(city_id)").eq("photo_id", photoId).order("created_at");
  const rows = data||[];
  let h = `<h4>Комментарии · ${rows.length}</h4>`;
  for (const c of rows){
    const parent = c.parent_id ? rows.find(x=>x.id===c.parent_id) : null;
    h += `<div class="comment" id="c${c.id}"><div class="head">${fmtDT(c.created_at)} · <a href="#c${c.id}">Ссылка</a></div>
    <b><a href="author.html?id=${c.author_id}">${esc(c.profiles?.username||"")}</a></b>${roleBadge(c.profiles?.role)}
    ${parent?`<div class="quote">&gt; ${esc(parent.profiles?.username||"")}: ${esc((parent.text||"").slice(0,120))}</div>`:""}
    <div>${esc(c.text)}</div>
    <div class="small"><span class="rate${c.rating<0?" neg":""}">${c.rating>0?"+":""}${c.rating}</span>
    ${SESSION?` · <a href="#" onclick="voteComment(${c.id},1);return false">+</a> / <a href="#" onclick="voteComment(${c.id},-1);return false">−</a> · <a href="#" onclick="replyTo(${c.id});return false">Ответить</a>`:""}</div></div>`;
  }
  h += SESSION
    ? `<h4>Ваш комментарий</h4><div id="replyinfo"></div><textarea id="ctext" rows="4" cols="70"></textarea><br><button class="btn primary" id="csend">Отправить</button>`
    : `<div class="box">Вы не вошли на сайт. Комментарии могут оставлять только зарегистрированные пользователи.</div>`;
  mount.innerHTML = h;
  window._reply = null;
  window.replyTo = id => { window._reply = id; $("#replyinfo").innerHTML = `<div class="small">Ответ на комментарий #${id} · <a href="#" onclick="_reply=null;this.parentNode.remove();return false">отменить</a></div>`; };
  window.voteComment = async (id,v) => { const { error } = await sb.rpc("rate_comment",{p_comment:id,p_value:v}); if(error) flash(error.message,true); else loadComments(photoId,mount); };
  const btn = $("#csend"); if(btn) btn.onclick = async () => {
    const text = $("#ctext").value.trim(); if(!text) return;
    const { error } = await sb.rpc("add_comment",{p_photo:photoId,p_text:text,p_parent:window._reply});
    if(error) flash(error.message,true); else loadComments(photoId,mount);
  };
}

// ---------- работа с фото: сжатие в браузере + EXIF + загрузка в R2 ----------
async function resizeBlob(bmp, max, quality){
  const scale = Math.min(1, max/Math.max(bmp.width,bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width*scale); c.height = Math.round(bmp.height*scale);
  c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
  return new Promise(res => c.toBlob(res,"image/jpeg",quality));
}
async function makeVersions(file){
  const bmp = await createImageBitmap(file);
  let main = await resizeBlob(bmp,1280,0.85);
  if (main.size > 1_400_000) main = await resizeBlob(bmp,1280,0.7);
  const thumb = await resizeBlob(bmp,320,0.8);
  return { main, thumb, w:bmp.width, h:bmp.height };
}
async function uploadToR2(main, thumb){
  const fd = new FormData(); fd.append("main",main,"m.jpg"); fd.append("thumb",thumb,"s.jpg");
  const r = await fetch(CFG.UPLOAD_URL, { method:"POST", headers:{ Authorization:`Bearer ${SESSION.access_token}` }, body:fd });
  const j = await r.json(); if(!r.ok) throw new Error(j.error||"Ошибка загрузки");
  return j;
}
function parseEXIF(buf){
  try{
    const dv = new DataView(buf); if(dv.getUint16(0)!==0xFFD8) return null;
    let off=2;
    while(off+4<dv.byteLength){
      if(dv.getUint8(off)!==0xFF) break;
      const marker=dv.getUint8(off+1), size=dv.getUint16(off+2);
      if(marker===0xE1) return readExif(dv,off+4);
      off+=2+size;
    }
  }catch(e){}
  return null;
}
function readExif(dv,start){
  if(dv.getUint32(start)!==0x45786966) return null;
  const t=start+6, little=dv.getUint16(t)===0x4949;
  const u16=o=>dv.getUint16(o,little), u32=o=>dv.getUint32(o,little);
  const ifd0=t+u32(t+4), out={};
  const tags={0x010F:"Производитель камеры",0x0110:"Модель камеры",0x0131:"Программное обеспечение",0x0132:"Время съёмки"};
  const etags={0x829A:"Выдержка",0x829D:"Диафрагменное число",0x8827:"Чувствительность ISO",0x9003:"Время съёмки",0x920A:"Фокусное расстояние",0xA405:"Эквивалентное ФР",0x9209:"Вспышка"};
  function readIFD(base,map){
    const n=u16(base);
    for(let i=0;i<n;i++){
      const e=base+2+i*12, tag=u16(e), type=u16(e+2), cnt=u32(e+4);
      if(!(tag in map)) { if(tag===0x8769) readIFD(t+u32(e+8),etags); continue; }
      let v;
      if(type===2){ const o=cnt>4?t+u32(e+8):e+8; let s=""; for(let k=0;k<cnt-1;k++) s+=String.fromCharCode(dv.getUint8(o+k)); v=s; }
      else if(type===3) v=u16(e+8);
      else if(type===4) v=u32(e+8);
      else if(type===5){ const o=t+u32(e+8); const num=u32(o),den=u32(o+4); v=den?num/den:0; if(tag===0x829A) v=num<den?`1/${Math.round(den/num)} с`:`${v} с`; else if(tag===0x920A||tag===0x829D) v=Math.round(v*100)/100; }
      if(v!==undefined) out[map[tag]]=v;
    }
  }
  readIFD(ifd0,tags);
  if(out["Фокусное расстояние"]) out["Фокусное расстояние"]+=" мм";
  if(out["Эквивалентное ФР"]) out["Эквивалентное ФР"]+=" мм";
  return Object.keys(out).length?out:null;
}

layout();
initAuth().then(() => { const fn = window.PAGES?.[document.body.dataset.page]; if(fn) fn(); });
