window.PAGES = {};

// ---------- ГЛАВНАЯ ----------
PAGES.index = async () => {
  const since = new Date(Date.now()-864e5).toISOString();
  const [{ data: recent }, { data: top }, { data: cityNews }, { data: siteNews }, { data: added }, { data: cities }, { data: countries }] = await Promise.all([
    sb.from("photos").select(PHOTO_SELECT).in("status",["published","conditional"]).order("published_at",{ascending:false}).limit(24),
    sb.from("photos").select(PHOTO_SELECT).in("status",["published","conditional"]).gte("published_at",since).order("views",{ascending:false}).limit(10),
    sb.from("news").select("*, cities(name)").eq("kind","city").order("created_at",{ascending:false}).limit(12),
    sb.from("news").select("*").eq("kind","site").order("created_at",{ascending:false}).limit(6),
    sb.from("photos").select("city_id, cities(name)").in("status",["published","conditional"]).gte("published_at",since).limit(2000),
    sb.from("cities").select("id,name,country_code,region").eq("status","published").order("name"),
    sb.from("countries").select("*").order("name")
  ]);
  const byCity = {}; (added||[]).forEach(p => { const n=p.cities?.name||"?"; byCity[n]=(byCity[n]||0)+1; });
  const byCountry = {}; (cities||[]).forEach(c => { (byCountry[c.country_code] ||= []).push(c); });
  $("#content").innerHTML = `<div class="grid2">
    <div class="side"><h4>Самые популярные за 24 часа</h4>${(top||[]).map((p,i)=>`<div class="small" style="margin:4px 0">${i+1}. <a href="photo.html?id=${p.id}">${photoCap(p)}</a> · 👁 ${p.views}</div>`).join("")||'<div class="muted">Пока пусто</div>'}
      <h4>Поиск подвижного состава</h4><form action="list.html" class="box"><input name="number" placeholder="Бортовой номер"> <button class="btn">Найти</button></form>
      <h4>Новости сайта</h4>${(siteNews||[]).map(n=>`<div class="small" style="margin:5px 0"><b>${fmtD(n.created_at)}</b><br>${esc(n.text)}</div>`).join("")||'<div class="muted">Нет новостей</div>'}</div>
    <div class="col"><h4>Недавно добавленные фото</h4><div class="thumbs">${(recent||[]).map(p=>thumb(p)).join("")||'<div class="muted">Фотографий пока нет. <a href="upload.html">Загрузите первую!</a></div>'}</div>
      <h4>Новости ГЭТ</h4>${(cityNews||[]).map(n=>`<div style="margin:6px 0"><b>${esc(n.cities?.name||"")}</b>, <b>${fmtD(n.created_at)}</b><br>${esc(n.text)}</div>`).join("")||'<div class="muted">Нет новостей</div>'}
      <h4>Добавлено за последние 24 часа</h4><div class="small">${Object.entries(byCity).map(([c,n])=>`<b>${esc(c)}</b>: +${n}`).join(" · ")||"—"}</div></div></div>
    <h4>Регионы, города и системы</h4><div class="country-cols">${(countries||[]).filter(c=>byCountry[c.code]).map(c=>`<h4>${esc(c.name)}</h4>${byCountry[c.code].map(x=>`<div><a href="city.html?id=${x.id}">${esc(x.name)}</a></div>`).join("")}`).join("")||'<div class="muted">Городов пока нет. <a href="country.html">Создайте первый!</a></div>'}</div>`;
};

// ---------- СТРАНЫ / ГОРОДА + СОЗДАНИЕ ГОРОДА ----------
PAGES.country = async () => {
  const code = q("code"), kind = q("t");
  const { data: countries } = await sb.from("countries").select("*").order("name");
  if (!code){
    $("#content").innerHTML = `<h1>Список городов по регионам</h1>
      ${kind?`<div class="crumbs">Вид транспорта: <b>${kindName(kind)}</b></div>`:""}
      <div class="box">Нет нужного города? <a href="country.html?new=1"><b>Создать свой город</b></a> — после модерации он будет опубликован для всех.</div>
      <h4>Выберите страну:</h4><div class="country-cols">${countries.map(c=>`<div><a href="country.html?code=${c.code}${kind?`&t=${kind}`:""}">${esc(c.name)}</a></div>`).join("")}</div>`;
    if (q("new")) showCityForm(countries);
    return;
  }
  const country = countries.find(c=>c.code===code);
  let req = sb.from("cities").select("*, profiles(username)").eq("country_code",code).eq("status","published").order("name");
  if (kind) req = req.contains("kinds",[kind]);
  const { data: cities } = await req;
  const byRegion = {}; (cities||[]).forEach(c => { (byRegion[c.region||"—"] ||= []).push(c); });
  $("#content").innerHTML = `<div class="crumbs"><a href="country.html">Страны</a> → ${esc(country?.name||code)}</div>
    <h1>${esc(country?.name||code)}</h1>
    ${Object.entries(byRegion).map(([r,cs])=>`<h4>${esc(r)}</h4>${cs.map(c=>`<div style="margin:3px 0"><a href="city.html?id=${c.id}"><b>${esc(c.name)}</b></a> <span class="small muted">${c.kinds.map(kindName).join(", ")} · добавил ${esc(c.profiles?.username||"")}</span></div>`).join("")}`).join("")||'<div class="muted">В этой стране пока нет опубликованных городов.</div>'}
    <div class="box"><a href="country.html?new=1&code=${code}">Создать город в этой стране</a></div>`;
  if (q("new")) showCityForm(countries, code);
};
function showCityForm(countries, pre){
  if (!SESSION){ flash("Войдите, чтобы создать город", true); return; }
  const div = document.createElement("div");
  div.innerHTML = `<h4>Создание города</h4><div class="box">
    <div class="formrow"><label>Название города *</label><input id="c_name" size="40"></div>
    <div class="formrow"><label>Страна *</label><select id="c_country">${countries.map(c=>`<option value="${c.code}" ${c.code===pre?"selected":""}>${esc(c.name)}</option>`).join("")}</select></div>
    <div class="formrow"><label>Регион / область</label><input id="c_region" size="40"></div>
    <div class="formrow"><label>Виды транспорта *</label>${KINDS.map(([k,n])=>`<label><input type="checkbox" class="c_kind" value="${k}"> ${n}</label>`).join("")}</div>
    <div class="formrow"><label>Описание (системы, история)</label><textarea id="c_desc" rows="4" cols="60"></textarea></div>
    <div class="formrow"><label>Координаты (широта, долгота — необязательно)</label><input id="c_lat" size="10"> <input id="c_lon" size="10"></div>
    <button class="btn primary" id="c_send">Отправить на модерацию</button>
    <div class="small muted">Город появится в общих списках только после одобрения администрацией.</div></div>`;
  $("#content").appendChild(div);
  $("#c_send").onclick = async () => {
    const kinds = [...document.querySelectorAll(".c_kind:checked")].map(x=>x.value);
    if (!$("#c_name").value.trim() || !kinds.length) return flash("Укажите название и хотя бы один вид транспорта", true);
    const { error } = await sb.from("cities").insert({ name:$("#c_name").value.trim(), country_code:$("#c_country").value,
      region:$("#c_region").value.trim()||null, kinds, description:$("#c_desc").value.trim()||null,
      lat:parseFloat($("#c_lat").value)||null, lon:parseFloat($("#c_lon").value)||null, created_by:SESSION.user.id });
    if (error) flash(error.message, true);
    else { flash("Город отправлен на модерацию. Статус виден в личном кабинете."); div.remove(); }
  };
}

// ---------- СТРАНИЦА ГОРОДА ----------
PAGES.city = async () => {
  const id = +q("id");
  const { data: c } = await sb.from("cities").select("*, profiles(username), countries(name)").eq("id",id).single();
  if (!c){ $("#content").innerHTML = "Город не найден"; return; }
  const [{ data: depots }, { data: news }, { data: gals }, { data: photos }, { data: topAuthors }] = await Promise.all([
    sb.from("depots").select("*").eq("city_id",id).order("kind"),
    sb.from("news").select("*").eq("kind","city").eq("city_id",id).order("created_at",{ascending:false}).limit(20),
    sb.from("galleries").select("*").eq("city_id",id),
    sb.from("photos").select(PHOTO_SELECT).eq("city_id",id).in("status",["published","conditional"]).order("published_at",{ascending:false}).limit(12),
    sb.from("photos").select("author_id, profiles(username)").eq("city_id",id).in("status",["published","conditional"]).limit(5000)
  ]);
  const cnt = {}; (topAuthors||[]).forEach(p=>{ const k=p.author_id; cnt[k]=cnt[k]||{n:0,u:p.profiles?.username}; cnt[k].n++; });
  const top = Object.entries(cnt).sort((a,b)=>b[1].n-a[1].n).slice(0,3);
  const kindsPresent = [...new Set((depots||[]).map(d=>d.kind))];
  const kindSections = (c.kinds||[]).map(k => {
    const ds = (depots||[]).filter(d=>d.kind===k);
    const titles = {tram:"Трамвайные предприятия",troll:"Троллейбусные предприятия",metro:"Предприятия метрополитена",monorail:"Предприятия монорельса",ebus:"Предприятия электробусов"};
    return `<h4>${titles[k]||kindName(k)+" — предприятия"}</h4>
      <div class="small" style="margin-bottom:4px"><a href="list.html?city=${id}&t=${k}">Список подвижного состава</a> · <a href="models.html?t=${k}">Список моделей</a></div>
      ${ds.map(d=>`<div class="depot"><span class="mark">${d.closed?"×":"•"}</span> <b>${esc(d.name)}</b>
        ${d.description?`<div class="small">${esc(d.description)}</div>`:""}
        ${d.address?`<div class="small">Адрес: <b>${esc(d.address)}</b></div>`:""}
        ${d.routes?`<div class="small">Обслуживаемые маршруты: ${esc(d.routes)}</div>`:""}
        <div class="small"><a href="list.html?city=${id}&depot=${d.id}">Составы</a></div></div>`).join("")||'<div class="muted small">Предприятия не добавлены</div>'}`;
  }).join("");
  $("#content").innerHTML = `
    <div class="crumbs"><a href="country.html?code=${c.country_code}">${esc(c.countries?.name||"")}</a> → ${esc(c.name)}</div>
    <h1>${esc(c.name)}</h1>
    ${c.status!=="published"?`<div class="flash err">Статус города: ${c.status==="pending"?"ожидает модерации":"отклонён"}${c.reject_reason?` (${esc(c.reject_reason)})`:""}. ${isStaff()?`<a href="citymod.html">Перейти к модерации</a>`:""}</div>`:""}
    ${c.description?`<div class="box">${esc(c.description)}</div>`:""}
    <div class="grid2"><div class="col">
      <h4>Хронология</h4>${(news||[]).map(n=>`<div style="margin:5px 0"><b>${fmtD(n.created_at)}</b> — ${esc(n.text)}</div>`).join("")||'<div class="muted">Записей нет</div>'}
      ${kindSections}
      <h4>Фотогалереи</h4>${(gals||[]).map(g=>`<div><a href="gallery.html?id=${g.id}">${esc(g.title)}</a></div>`).join("")||'<div class="muted small">Галерей нет</div>'}
      <h4>Последние фотографии</h4><div class="thumbs">${(photos||[]).map(p=>thumb(p)).join("")||'<div class="muted">Нет фото</div>'}</div>
    </div><div class="side">
      <h4>Быстрый поиск ТС</h4><form action="list.html" class="box"><input type="hidden" name="city" value="${id}"><input name="number" placeholder="Бортовой номер"> <button class="btn">Найти</button></form>
      <h4>Активные фотографы города</h4>${top.map(([uid,v],i)=>`<div>${i+1}-е место: <b><a href="author.html?id=${uid}">${esc(v.u||"")}</a></b> — ${v.n} фото</div>`).join("")||'<div class="muted">Нет данных</div>'}
      <div class="small muted" style="margin-top:8px">Город добавил: ${esc(c.profiles?.username||"")}${c.published_at?`<br>Опубликован ${fmtD(c.published_at)}`:""}</div>
    </div></div>`;
};

// ---------- ТАБЛИЦЫ ПОДВИЖНОГО СОСТАВА ----------
PAGES.list = async () => {
  const city=+q("city")||null, depot=+q("depot")||null, model=+q("model")||null, t=q("t"),
        purpose=q("purpose")||"any", sort=q("sort")||"number", show=q("show")||"split", page=+q("page")||1, num=q("number");
  const size=100;
  let req = sb.from("vehicles").select("*, cities(name), depots(name), models(name,kind)",{count:"exact"});
  if(city) req=req.eq("city_id",city); if(depot) req=req.eq("depot_id",depot); if(model) req=req.eq("model_id",model);
  if(t) req=req.eq("models.kind",t); if(purpose!=="any") req=req.eq("purpose",purpose);
  if(num) req=req.ilike("number",`%${num}%`);
  const inactive=["scrapped","transferred","renumbered","modernized","plate","unknown"];
  if(show==="active") req=req.not("status","in",`(${inactive.join(",")})`);
  const sortMap={number:"number",series:"serial",since:"since_date",withdrawn:"withdrawn_date",built:"built",scrapped:"scrapped_date",note:"note"};
  req=req.order(sortMap[sort]||"number",{ascending:true,nullsFirst:false}).range((page-1)*size,page*size-1);
  const { data: rows, count } = await req;
  let title="Список подвижного состава", sub="";
  if(city){ const { data:c } = await sb.from("cities").select("name").eq("id",city).single(); sub=c?.name||""; }
  if(model){ const { data:m } = await sb.from("models").select("name").eq("id",model).single(); sub=(sub?sub+", ":"")+(m?.name||""); }
  if(t) sub=(sub?sub+", ":"")+kindName(t).toLowerCase();
  const base=`list.html?city=${city||""}&depot=${depot||""}&model=${model||""}&t=${t||""}&purpose=${purpose}&sort=${sort}&show=${show}&number=${num||""}`;
  const cols=["№","Модель","Зав.№","Постр.","С...","Нач.раб.","Отставл.","По...","Депо/Парк","Примечание"];
  const table = rows => `<table class="data"><tr>${cols.map(c=>`<th>${c}</th>`).join("")}</tr>
    ${rows.map(v=>`<tr class="st-${v.status}">
      <td><a href="vehicle.html?id=${v.id}"><b>${esc(v.number)}</b></a></td>
      <td><a href="model.html?id=${v.model_id}">${esc(v.models?.name||"")}</a></td>
      <td>${esc(v.serial||"")}</td><td>${esc(v.built||"")}</td><td>${esc(v.since_date||"")}</td>
      <td>${esc(v.start_date||"")}</td><td>${esc(v.withdrawn_date||"")}</td><td>${esc(v.scrapped_date||"")}</td>
      <td>${esc(v.depots?.name||"")}</td><td class="small">${esc(v.note||"")}</td></tr>`).join("")}</table>`;
  const active=(rows||[]).filter(v=>!inactive.includes(v.status)), dead=(rows||[]).filter(v=>inactive.includes(v.status));
  $("#content").innerHTML = `<h1>${title}</h1>${sub?`<h2>${esc(sub)}</h2>`:""}
    <div class="filters">Назначение: ${["any","passenger","service","museum"].map(p=>p===purpose?`<b>${{any:"любое",passenger:"пассажирские",service:"служебные",museum:"музейные"}[p]}</b>`:`<a href="${base}&purpose=${p}">${{any:"любое",passenger:"пассажирские",service:"служебные",museum:"музейные"}[p]}</a>`).join(" · ")}</div>
    <div class="filters">Сортировать по: ${Object.entries({number:"бортовому номеру",series:"серии и госномеру",since:"дате поступления",withdrawn:"дате выбытия",built:"дате постройки",scrapped:"дате утилизации",note:"+ примечание"}).map(([k,n])=>k===sort?`<b>${n}</b>`:`<a href="${base}&sort=${k}">${n}</a>`).join(" · ")}</div>
    ${pager(count||0,page,size,base)}
    ${show==="split"?table(active)+(dead.length?`<h4>Списанные, переданные и модернизированные ТС</h4>${table(dead)}`:""):table(rows||[])}
    <div class="small muted">Показано записей: ${(rows||[]).length} из ${count||0}</div>
    ${pager(count||0,page,size,base)}
    <h4>Цветовые обозначения</h4><div class="legend">${Object.entries(VSTATUS).map(([k,n])=>`<span class="st-${k}">${n}</span>`).join("")}</div>
    <h4>Настройки</h4><div class="filters">${Object.entries({split:"Списанные и переданные отдельно",all:"Всё в одной таблице",active:"Сначала только действующие"}).map(([k,n])=>k===show?`<b>${n}</b>`:`<a href="${base}&show=${k}">${n}</a>`).join(" · ")}</div>
    ${isStaff()?`<div class="box"><a href="lk.html?tab=vehicle">Добавить/редактировать ТС (админ)</a></div>`:`<div class="box"><a href="lk.html?tab=subs">Предложить дополнения к базе</a></div>`}`;
};

// ---------- СТРАНИЦА ТС ----------
PAGES.vehicle = async () => {
  const id=+q("id");
  const { data:v } = await sb.from("vehicles").select("*, cities(name,id), depots(name), models(name,id)").eq("id",id).single();
  if(!v){ $("#content").innerHTML="ТС не найдено"; return; }
  const { data:pv } = await sb.from("photo_vehicles").select("bind, photos("+PHOTO_SELECT+")").eq("vehicle_id",id);
  const all=(pv||[]).map(x=>({bind:x.bind,p:x.photos})).filter(x=>x.p&&["published","conditional"].includes(x.p.status));
  const mains=all.filter(x=>x.bind==="main").map(x=>x.p), sec=all.filter(x=>x.bind==="secondary").map(x=>x.p), cond=all.filter(x=>x.bind==="conditional").map(x=>x.p);
  const byYear={}; mains.forEach(p=>{ (byYear[p.shot_year||"—"] ||= []).push(p); });
  $("#content").innerHTML = `<h1>${esc(v.cities?.name||"")}, ${esc(v.models?.name||"")} № ${esc(v.number)}</h1>
    <table class="data" style="max-width:640px">
      <tr><td>Город:</td><td><b><a href="city.html?id=${v.city_id}">${esc(v.cities?.name||"")}</a></b></td></tr>
      <tr><td>Депо/Парк:</td><td><b>${esc(v.depots?.name||"")}</b></td></tr>
      <tr><td>Модель:</td><td><b><a href="model.html?id=${v.model_id}">${esc(v.models?.name||"")}</a></b></td></tr>
      <tr><td>Построен:</td><td><b>${esc(v.built||"")}</b></td></tr>
      <tr><td>Заводской №:</td><td><b>${esc(v.serial||"")}</b></td></tr>
      ${v.plate?`<tr><td>Госномер:</td><td><b>${esc(v.plate)}</b></td></tr>`:""}
      <tr><td>Текущее состояние:</td><td><span class="st-${v.status}" style="padding:1px 6px">${VSTATUS[v.status]}</span></td></tr>
      <tr><td>Назначение:</td><td>${{passenger:"Пассажирский",service:"Служебный",museum:"Музейный"}[v.purpose]}</td></tr>
      ${v.history?`<tr><td>История:</td><td class="small">${esc(v.history)}</td></tr>`:""}
      ${v.note?`<tr><td>Примечание:</td><td class="small">${esc(v.note)}</td></tr>`:""}
    </table>
    <div class="small">Второстепенные фото (${sec.length}): <a href="#" onclick="document.getElementById('sec').style.display='flex';return false">показывать</a> ·
    Условные фото (${cond.length}): <a href="#" onclick="document.getElementById('cond').style.display='flex';return false">показывать</a></div>
    <h4>Фотографии</h4>
    ${Object.keys(byYear).sort((a,b)=>b-a).map(y=>`<h4>${y}</h4><div class="thumbs">${byYear[y].map(p=>thumb(p)).join("")}</div>`).join("")||'<div class="muted">Фотографий нет</div>'}
    <div class="thumbs" id="sec" style="display:none">${sec.map(p=>thumb(p)).join("")}</div>
    <div class="thumbs" id="cond" style="display:none">${cond.map(p=>thumb(p)).join("")}</div>
    <h4>Списки подвижного состава</h4><div class="small">
      <a href="list.html?city=${v.city_id}&depot=${v.depot_id||""}&model=${v.model_id}">${esc(v.cities?.name||"")} → ${esc(v.depots?.name||"")} → ${esc(v.models?.name||"")}</a><br>
      <a href="list.html?city=${v.city_id}&model=${v.model_id}">${esc(v.cities?.name||"")} → ${esc(v.models?.name||"")}</a><br>
      <a href="list.html?model=${v.model_id}">${esc(v.models?.name||"")} (все города)</a></div>`;
};

// ---------- МОДЕЛИ ----------
PAGES.models = async () => {
  const t=q("t")||"tram";
  const { data } = await sb.from("models").select("*").eq("kind",t).order("name");
  $("#content").innerHTML = `<h1>Модели — ${kindName(t)}</h1>
    <div class="filters">${KINDS.map(([k,n])=>k===t?`<b>${n}</b>`:`<a href="models.html?t=${k}">${n}</a>`).join(" · ")}</div>
    <table class="data" style="max-width:700px"><tr><th>Модель</th><th>Производитель</th></tr>
    ${(data||[]).map(m=>`<tr><td><a href="model.html?id=${m.id}">${esc(m.name)}</a></td><td>${esc(m.manufacturer||"")}</td></tr>`).join("")||'<tr><td colspan="2" class="muted">Моделей пока нет</td></tr>'}</table>
    ${isStaff()?`<div class="box"><a href="lk.html?tab=vehicle">Добавить модель</a></div>`:""}`;
};
PAGES.model = async () => {
  const id=+q("id");
  const { data:m } = await sb.from("models").select("*").eq("id",id).single();
  if(!m){ $("#content").innerHTML="Модель не найдена"; return; }
  const { data:vs } = await sb.from("vehicles").select("status,purpose,city_id,cities(name,country_code,countries(name))").eq("model_id",id);
  const groups={passenger:{},service:{},museum:{}};
  (vs||[]).forEach(v=>{ const g=groups[v.purpose]||groups.passenger; const cn=v.cities?.countries?.name||"?"; const city=v.cities?.name||"?";
    (g[cn] ||= {})[city] ||= {total:0,active:0,id:v.city_id}; g[cn][city].total++; if(v.status==="operating") g[cn][city].active++; });
  const sect=(title,g)=>{ const countries=Object.keys(g); if(!countries.length) return "";
    let tot=0,act=0; const rows=countries.sort().map(cn=>{ let ct=0,ca=0;
      const cities=Object.entries(g[cn]).map(([city,v])=>{ct+=v.total;ca+=v.active;return `<tr><td style="padding-left:22px"><a href="list.html?city=${v.id}&model=${id}">${esc(city)}</a></td><td>${v.total} / ${v.active}</td></tr>`;}).join("");
      tot+=ct;act+=ca; return `<tr><th>${esc(cn)}</th><th>${ct} / ${ca}</th></tr>${cities}`;}).join("");
    return `<h4>${title}</h4><table class="data" style="max-width:420px"><tr><th>Город</th><th>Кол-во</th></tr>${rows}<tr><th>Всего</th><th>${tot} / ${act}</th></tr></table>`; };
  $("#content").innerHTML = `<h1>${esc(m.name)}</h1>
    ${m.manufacturer?`<div class="muted">${esc(m.manufacturer)}</div>`:""}
    ${m.description?`<div class="box">${esc(m.description)}</div>`:""}
    <div class="small"><a href="models.html?t=${m.kind}">К списку моделей</a> · <a href="list.html?model=${id}">Список подвижного состава</a></div>
    <h2>Эксплуатация в городах</h2><div class="small muted">Через косую черту указано количество всего ПС / только действующего ПС.</div>
    ${sect("Как линейный ПС",groups.passenger)}${sect("Как служебный ПС",groups.service)}${sect("Как музейный ПС",groups.museum)}`;
};

// ---------- СТРАНИЦА ФОТО ----------
PAGES.photo = async () => {
  const id=+q("id");
  const { data:p } = await sb.from("photos").select(PHOTO_SELECT+", profiles(username,city_id,role)").eq("id",id).single();
  if(!p){ $("#content").innerHTML="Фото не найдено"; return; }
  const visible=["published","conditional"].includes(p.status);
  if(visible) sb.rpc("bump_views",{p_photo:id});
  const [{ data:ratings }, { data:votes }] = await Promise.all([
    sb.from("photo_ratings").select("value, profiles(username)").eq("photo_id",id),
    canMod()?sb.from("photo_votes").select("*, profiles(username)").eq("photo_id",id):Promise.resolve({data:null})
  ]);
  const binds=(p.photo_vehicles||[]).sort((a,b)=>a.position-b.position);
  const mainV=binds.find(b=>b.bind==="main")?.vehicles;
  let vTable="";
  if(mainV){
    const { data:v } = await sb.from("vehicles").select("*, depots(name), models(name,id)").eq("id",mainV.id).single();
    if(v) vTable=`<h4><a href="vehicle.html?id=${v.id}">${esc(p.cities?.name||"")}, ${esc(v.models?.name||"")} № ${esc(v.number)}</a></h4>
      <table class="data" style="max-width:560px">
      <tr><td>Депо/Парк:</td><td><b>${esc(v.depots?.name||"")}</b></td></tr>
      <tr><td>Модель:</td><td><b><a href="model.html?id=${v.model_id}">${esc(v.models?.name||"")}</a></b></td></tr>
      <tr><td>Построен:</td><td><b>${esc(v.built||"")}</b></td></tr>
      <tr><td>Заводской №:</td><td><b>${esc(v.serial||"")}</b></td></tr>
      <tr><td>Текущее состояние:</td><td>${VSTATUS[v.status]}</td></tr>
      <tr><td>Назначение:</td><td>${{passenger:"Пассажирский",service:"Служебный",museum:"Музейный"}[v.purpose]}</td></tr>
      ${v.history?`<tr><td colspan="2" class="small">${esc(v.history)}</td></tr>`:""}</table>`;
  }
  const exifRows=p.exif?Object.entries(p.exif).map(([k,v])=>`<tr><td>${esc(k)}:</td><td>${esc(v)}</td></tr>`).join(""):"";
  const reasons=(p.status==="rejected"?p.reject_reasons:p.held_reasons)||[];
  let reasonTitles=[];
  if(reasons.length){ const { data:rm } = await sb.from("remarks").select("id,title").in("id",reasons.filter(x=>x>0)); reasonTitles=(rm||[]).map(r=>r.title); if(reasons.includes(0)) reasonTitles.unshift("Фото не подлежит публикации"); }
  const authorControls = SESSION&&p.author_id===SESSION.user.id ? `
    ${p.status==="held"?`<div class="box">Фото задержано для исправления. <a href="upload.html?fix=${p.id}">Исправить и вернуть в очередь</a> · <a href="#" id="refuse">Отказаться от исправления (−1 к индексу)</a></div>`:""}
    ${p.status==="rejected"?`<div class="box"><a href="#" id="review">Подать заявку на пересмотр</a></div>`:""}`:"";
  $("#content").innerHTML = `
    ${!visible?`<div class="flash err">${statusBadge(p.status)} ${reasonTitles.length?`<br>Замечания: <b>${reasonTitles.map(esc).join("; ")}</b>`:""} ${canMod()&&p.status==="queue"?`· <a href="review.html?id=${p.id}">Рассмотреть</a>`:""}</div>`:""}
    ${authorControls}
    <div class="photo-main"><span class="photo-nav">‹</span><img src="${esc(p.url_main)}" alt=""><span class="photo-nav">›</span></div>
    <div class="caption">${photoCap(p)}</div>
    <div><b>${esc(p.place||"")}</b></div>
    <div>Автор: <b><a href="author.html?id=${p.author_id}">${esc(p.profiles?.username||"")}</a></b>${roleBadge(p.profiles?.role)} · Дата: <b>${esc(p.shot_date||"")}</b></div>
    ${p.note?`<div class="small">${esc(p.note)}</div>`:""}
    <div class="grid2"><div class="col">
      <h4>Статистика</h4><div>Лицензия: <b>${esc(p.license)}</b>${p.not_author?` · Источник: ${esc(p.source||"")}`:""}</div>
      <div>Опубликовано <b>${fmtDT(p.published_at)}</b></div><div>Просмотров — <b>${p.views}</b></div>
      <h4>Оценка</h4><div>Рейтинг: <b class="rate${p.rating<0?" neg":""}">${p.rating>0?"+":""}${p.rating}</b>
      ${SESSION&&p.author_id!==SESSION.user.id&&visible?` <button class="btn" onclick="ratePhoto(1)">+1</button> <button class="btn" onclick="ratePhoto(-1)">−1</button>`:""}</div>
      <div class="small">${(ratings||[]).map(r=>`${esc(r.profiles?.username||"")} ${r.value>0?"+1":"−1"}`).join(" · ")}</div>
    </div><div class="col">${vTable}
      ${exifRows?`<h4>Параметры съёмки</h4><table class="data" style="max-width:460px">${exifRows}</table>`:""}
    </div></div>
    ${votes?`<h4>Голоса модераторов</h4><table class="data" style="max-width:600px"><tr><th>Модератор</th><th>И</th><th>К</th><th>Особое</th></tr>${votes.map(v=>`<tr><td>${esc(v.profiles?.username||"")}</td><td>${v.info>0?"+":v.info<0?"−":"0"}</td><td>${v.quality>0?"+":v.quality<0?"−":"0"}</td><td>${v.reject?"не подлежит":v.hold?"задержать":""}</td></tr>`).join("")}</table>`:""}
    <div id="comments"></div>`;
  window.ratePhoto = async v => { const { error } = await sb.rpc("rate_photo",{p_photo:id,p_value:v}); if(error) flash(error.message,true); else location.reload(); };
  const rf=$("#refuse"); if(rf) rf.onclick=async e=>{e.preventDefault(); if(confirm("Отказаться от исправления? Индекс −1.")){ await sb.rpc("refuse_hold",{p_photo:id}); location.reload();}};
  const rv=$("#review"); if(rv) rv.onclick=async e=>{e.preventDefault(); const c=prompt("Аргументы для пересмотра:"); if(c!==null){ const {error}=await sb.rpc("request_review",{p_photo:id,p_comment:c}); if(error) flash(error.message,true); else location.reload(); }};
  loadComments(id, $("#comments"));
};

// ---------- ГАЛЕРЕИ ----------
PAGES.gallery = async () => {
  const id=+q("id")||null, page=+q("page")||1;
  let req=sb.from("photos").select(PHOTO_SELECT,{count:"exact"}).in("status",["published","conditional"]);
  let title="Разные фотогалереи";
  if(id){ req=req.eq("gallery_id",id); const { data:g }=await sb.from("galleries").select("*, cities(name)").eq("id",id).single(); title=g?.title||"Галерея";
    $("#content").innerHTML=`<div class="crumbs">${g?.cities?`<a href="city.html?id=${g.city_id}">${esc(g.cities.name)}</a> → `:""}${esc(title)}</div><h1>${esc(title)}</h1>${g?.description?`<div class="box">${esc(g.description)}</div>`:""}<div id="g"></div>`;
  } else { req=req.not("gallery_id","is",null); $("#content").innerHTML=`<h1>${title}</h1><div id="g"></div>`; }
  const { data, count }=await req.order("shot_year",{ascending:false}).order("shot_month",{ascending:false}).order("shot_day",{ascending:false}).range((page-1)*CFG.PAGE,page*CFG.PAGE-1);
  $("#g").innerHTML=`${pager(count||0,page,CFG.PAGE,`gallery.html?id=${id||""}`)}<div class="thumbs">${(data||[]).map(p=>thumb(p)).join("")||'<div class="muted">Пусто</div>'}</div>
    <div class="small muted">Показано изображений: ${(data||[]).length} из ${count||0}. Фотографии отсортированы по дате съёмки, вверху самые новые.</div>${pager(count||0,page,CFG.PAGE,`gallery.html?id=${id||""}`)}`;
};

// ---------- ЛЕНТА ОБНОВЛЕНИЙ / ТОП ----------
PAGES.update = async () => {
  const page=+q("page")||1, city=+q("city")||"", author=q("author")||"", time=+q("time")||72;
  const since=new Date(Date.now()-time*36e5).toISOString();
  let req=sb.from("photos").select(PHOTO_SELECT,{count:"exact"}).in("status",["published","conditional"]).gte("published_at",since);
  if(city) req=req.eq("city_id",city); if(author) req=req.eq("author_id",author);
  const { data, count }=await req.order("published_at",{ascending:false}).range((page-1)*CFG.PAGE,page*CFG.PAGE-1);
  const base=`update.html?time=${time}&city=${city}&author=${author}`;
  $("#content").innerHTML=`<h1>Новые фотографии за ${time} ч.</h1>
    <div class="filters">${[24,72,168].map(t=>t===time?`<b>${t} ч</b>`:`<a href="update.html?time=${t}">${t} ч</a>`).join(" · ")}</div>
    ${pager(count||0,page,CFG.PAGE,base)}
    <table class="data">${(data||[]).map(p=>`<tr><td style="white-space:nowrap">${fmtDT(p.published_at)}</td><td style="width:210px">${thumb(p)}</td><td>${p.note?esc(p.note):""}</td></tr>`).join("")||'<tr><td class="muted">Нет фото за период</td></tr>'}</table>
    <div class="small muted">Всего добавлено за выбранный период: ${count||0}</div>${pager(count||0,page,CFG.PAGE,base)}`;
};
PAGES.top = async () => {
  const mode=q("mode")||"views", since=new Date(Date.now()-864e5).toISOString();
  let req=sb.from("photos").select(PHOTO_SELECT).in("status",["published","conditional"]).gte("published_at",since);
  req = mode==="commented"?req.order("comments_count",{ascending:false}):req.order("views",{ascending:mode==="reverse"});
  const { data }=await req.limit(30);
  const titles={views:"30 самых просматриваемых фото за 24 часа",reverse:"30 самых непросматриваемых фото за 24 часа",commented:"Наиболее обсуждаемые за 24 часа"};
  $("#content").innerHTML=`<h1>${titles[mode]}</h1><div class="filters">${Object.entries(titles).map(([k,n])=>k===mode?`<b>${n}</b>`:`<a href="top.html?mode=${k}">${n}</a>`).join(" · ")}</div>
    <div class="thumbs">${(data||[]).map(p=>thumb(p)).join("")||'<div class="muted">Нет данных</div>'}</div>`;
};

// ---------- ЗАГРУЗКА ФОТО ----------
PAGES.upload = async () => {
  if(!SESSION){ $("#content").innerHTML=`<div class="flash err">К данному разделу имеют доступ только зарегистрированные пользователи. <a href="login.html">Войти</a></div>`; return; }
  const fix=+q("fix")||null;
  const [{ data:cities }, { data:models }] = await Promise.all([
    sb.from("cities").select("id,name").eq("status","published").order("name"),
    sb.from("models").select("id,name,kind").order("name")
  ]);
  const idx=PROFILE.upload_index, limit=idx<=10?Math.floor(idx):"∞";
  $("#content").innerHTML=`<h1>${fix?"Исправление фото #"+fix:"Загрузка фотографии"}</h1>
    <div class="box small">Индекс загрузки: <b>${idx}</b> · лимит на сегодня: <b>${limit}</b> · принимаются JPEG/WEBP, рекомендуемая ширина от 1024 px. Фото сжимается браузером автоматически. ${fix?"":"При индексе ≥55 — прямая публикация."}</div>
    <div class="formrow"><label>Файл *</label><input type="file" id="f_file" accept="image/jpeg,image/webp"></div>
    <div id="f_preview"></div>
    <div class="formrow"><label>Город *</label><select id="f_city"><option value="">— выберите —</option>${cities.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
    <div class="formrow"><label>Депо/Парк</label><select id="f_depot"></select></div>
    <div class="formrow"><label>Модель</label><select id="f_model"><option value="">—</option>${models.map(m=>`<option value="${m.id}">${esc(m.name)} (${kindName(m.kind)})</option>`).join("")}</select></div>
    <div class="formrow"><label>Бортовой номер (привязка к БД) *</label><select id="f_vehicle"></select>
      <div class="small">Тип привязки: <select id="f_bind"><option value="main">основная</option><option value="secondary">второстепенная</option><option value="conditional">условная</option></select>
      <button class="btn" id="f_addbind">Добавить ТС</button> <span class="muted">порядок — слева направо</span></div>
      <div id="f_binds" class="small"></div></div>
    <div class="formrow"><label>Маршрут</label><input id="f_route" size="12"></div>
    <div class="formrow"><label>Место съёмки (улица, остановка, депо)</label><input id="f_place" size="60"></div>
    <div class="formrow"><label>Дата съёмки * (день / месяц / год; можно только месяц или год)</label>
      <input id="f_day" size="3" placeholder="ДД"> <select id="f_month"><option value="">ММ</option>${MONTHS.map((m,i)=>`<option value="${i+1}">${m}</option>`).join("")}</select> <input id="f_year" size="5" placeholder="ГГГГ"></div>
    <div class="formrow"><label>Ракурс</label><div id="f_angles">${["↖","↑","↗","←","→","↙","↓","↘"].map(a=>`<span class="angle" data-a="${a}">${a}</span>`).join("")}
      <label><input type="checkbox" id="f_top"> вид сверху</label><label><input type="checkbox" id="f_bottom"> вид снизу</label></div></div>
    <div class="formrow"><label>Примечание</label><textarea id="f_note" rows="3" cols="60"></textarea></div>
    <div class="formrow"><label><input type="checkbox" id="f_notauthor"> Я не автор этого фото</label> <input id="f_source" size="40" placeholder="Автор / источник / разрешение"></div>
    <div class="formrow"><label>Лицензия</label><select id="f_license"><option>Copyright ©</option><option>CC BY</option><option>CC BY-SA</option><option>CC0 / Public Domain</option></select></div>
    <button class="btn primary" id="f_send">${fix?"Вернуть в очередь":"Отправить в очередь"}</button><div id="flash"></div>`;
  const bindings=[]; let angle="";
  document.querySelectorAll("#f_angles .angle").forEach(el=>el.onclick=()=>{document.querySelectorAll("#f_angles .angle").forEach(x=>x.classList.remove("on"));el.classList.add("on");angle=el.dataset.a;});
  async function fillDepots(){ const cid=+$("#f_city").value; const { data }=cid?await sb.from("depots").select("id,name").eq("city_id",cid):{data:[]};
    $("#f_depot").innerHTML='<option value="">—</option>'+(data||[]).map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join(""); fillVehicles(); }
  async function fillVehicles(){ const cid=+$("#f_city").value; let req=sb.from("vehicles").select("id,number,models(name)").limit(500);
    if(cid) req=req.eq("city_id",cid); const mid=+$("#f_model").value; if(mid) req=req.eq("model_id",mid);
    const { data }=await req; $("#f_vehicle").innerHTML='<option value="">—</option>'+(data||[]).map(v=>`<option value="${v.id}">№ ${esc(v.number)} — ${esc(v.models?.name||"")}</option>`).join(""); }
  $("#f_city").onchange=fillDepots; $("#f_model").onchange=fillVehicles; fillDepots();
  $("#f_addbind").onclick=()=>{ const vid=+$("#f_vehicle").value; if(!vid) return;
    bindings.push({vehicle_id:vid,bind:$("#f_bind").value});
    $("#f_binds").innerHTML=bindings.map((b,i)=>`${i+1}. ТС #${b.vehicle_id} (${b.bind})`).join(" · "); };
  let versions=null, exif=null;
  $("#f_file").onchange=async e=>{ const file=e.target.files[0]; if(!file) return;
    versions=await makeVersions(file); exif=parseEXIF(await file.arrayBuffer());
    $("#f_preview").innerHTML=`<img src="${URL.createObjectURL(versions.thumb)}" style="max-width:200px;border:1px solid #ccc"> <span class="small">${versions.w}×${versions.h}px → ${(versions.main.size/1024).toFixed(0)} КБ</span>`; };
  $("#f_send").onclick=async()=>{
    try{
      if(!fix&&!versions) throw new Error("Выберите файл");
      const y=+$("#f_year").value||null; if(!fix&&!y) throw new Error("Укажите хотя бы год съёмки");
      let urls={};
      if(versions){ flash("Загрузка файла…"); urls=await uploadToR2(versions.main,versions.thumb); }
      if(fix){ const { error }=await sb.rpc("resubmit_photo",{p_photo:fix,p_main:urls.url_main||null,p_thumb:urls.url_thumb||null});
        if(error) throw error; flash("Фото возвращено в очередь."); setTimeout(()=>location.href="lk.html",1200); return; }
      const payload={ city_id:+$("#f_city").value, url_main:urls.url_main, url_thumb:urls.url_thumb,
        width:versions.w, height:versions.h, route:$("#f_route").value.trim(), place:$("#f_place").value.trim(),
        shot_date:shotText(y,+$("#f_month").value||null,+$("#f_day").value||null),
        shot_year:y, shot_month:+$("#f_month").value||null, shot_day:+$("#f_day").value||null,
        angle:angle+($("#f_top").checked?"+top":"")+($("#f_bottom").checked?"+bottom":""),
        note:$("#f_note").value.trim(), not_author:$("#f_notauthor").checked, source:$("#f_source").value.trim(),
        license:$("#f_license").value, exif, bindings };
      const { data:id, error }=await sb.rpc("submit_photo",{payload});
      if(error) throw error;
      flash(`Фото #${id} отправлено. Статус — в личном кабинете.`); setTimeout(()=>location.href="lk.html",1500);
    }catch(e){ flash(e.message,true); }
  };
};

// ---------- ОЧЕРЕДЬ И РАССМОТРЕНИЕ ----------
PAGES.queue = async () => {
  if(!canMod()){ $("#content").innerHTML='<div class="flash err">Раздел доступен только фотомодераторам.</div>'; return; }
  const { data }=await sb.from("photos").select(PHOTO_SELECT).eq("status","queue").order("created_at");
  $("#content").innerHTML=`<h1>Очередь модерации · ${(data||[]).length}</h1>
    <div class="thumbs">${(data||[]).map(p=>thumb(p,`<div>${fmtDT(p.created_at)} · <a href="review.html?id=${p.id}"><b>Рассмотреть</b></a></div>`)).join("")||'<div class="muted">Очередь пуста</div>'}</div>`;
};
PAGES.review = async () => {
  if(!canMod()){ $("#content").innerHTML='<div class="flash err">Только фотомодераторы.</div>'; return; }
  const id=+q("id");
  const [{ data:p }, { data:remarks }, { data:votes }] = await Promise.all([
    sb.from("photos").select(PHOTO_SELECT).eq("id",id).single(),
    sb.from("remarks").select("*").order("id"),
    sb.from("photo_votes").select("*, profiles(username)").eq("photo_id",id)
  ]);
  if(!p){ $("#content").innerHTML="Фото не найдено"; return; }
  if(p.status!=="queue"){ $("#content").innerHTML=`Фото уже рассмотрено (${PSTATUS[p.status]}). <a href="queue.html">К очереди</a>`; return; }
  $("#content").innerHTML=`<h1>Рассмотрение фото #${id}</h1>
    <div class="photo-main"><img src="${esc(p.url_main)}"></div>
    <div class="caption">${photoCap(p)}</div><div>${esc(p.place||"")} · ${esc(p.shot_date||"")} · ракурс ${esc(p.angle||"")} · ${esc(p.note||"")}</div>
    <div class="small">Автор: ${esc(p.profiles?.username||"")}${p.not_author?` · не автор, источник: ${esc(p.source||"")}`:""} · загружено ${fmtDT(p.created_at)}</div>
    <h4>Голоса (${(votes||[]).length}/3)</h4><div class="small">${(votes||[]).map(v=>`${esc(v.profiles?.username||"")}: И${v.info>0?"+":v.info<0?"−":"0"} К${v.quality>0?"+":v.quality<0?"−":"0"}${v.reject?" · не подлежит":""}${v.hold?" · задержать":""}`).join(" · ")||"нет"}</div>
    <div class="votebox">
      <div class="formrow"><label>Информационная ценность (И)</label><select id="v_info"><option value="1">+ (повышенная)</option><option value="0" selected>средне</option><option value="-1">− (пониженная)</option></select></div>
      <div class="formrow"><label>Качество и красота (К)</label><select id="v_quality"><option value="1">+ (повышенная)</option><option value="0" selected>средне</option><option value="-1">− (пониженная)</option></select></div>
      <div class="formrow"><label><input type="checkbox" id="v_reject"> Фото не подлежит публикации</label>
      <label><input type="checkbox" id="v_hold"> Задержать для исправления</label></div>
      <div class="formrow"><label>Замечания (обязательны при оценке «−»)</label><div class="remarks-list">${remarks.map(r=>`<label><input type="checkbox" class="v_rem" value="${r.id}"> ${esc(r.title)}</label>`).join("")}</div></div>
      <div class="formrow"><label>Комментарий модератора</label><input id="v_comment" size="70"></div>
      <button class="btn primary" id="v_send">Проголосовать</button> <a href="queue.html">Следующее фото</a></div><div id="flash"></div>`;
  $("#v_send").onclick=async()=>{
    const { data:res, error }=await sb.rpc("cast_vote",{p_photo:id,p_info:+$("#v_info").value,p_quality:+$("#v_quality").value,
      p_reject:$("#v_reject").checked,p_hold:$("#v_hold").checked,
      p_remarks:[...document.querySelectorAll(".v_rem:checked")].map(x=>+x.value),p_comment:$("#v_comment").value.trim()});
    if(error) flash(error.message,true);
    else flash(`Голос учтён. Текущий статус: ${PSTATUS[res]||res}.`);
  };
};

// ---------- ЛИЧНЫЙ КАБИНЕТ ----------
PAGES.lk = async () => {
  if(!SESSION){ $("#content").innerHTML='<div class="flash err">Требуется вход. <a href="login.html">Войти</a></div>'; return; }
  const tab=q("tab")||"info";
  const tabs={info:"Информация",journal:"Журнал и мои фото",cities:"Мои города",subs:"Предложения ТС",vehicle:"База ТС (админ)"};
  $("#content").innerHTML=`<h1>Личный кабинет</h1><div class="filters">${Object.entries(tabs).filter(([k])=>k!=="vehicle"||isStaff()).map(([k,n])=>k===tab?`<b>${n}</b>`:`<a href="lk.html?tab=${k}">${n}</a>`).join(" · ")}</div><div id="lk"></div>`;
  const m=$("#lk");
  if(tab==="info"){
    const { count:today }=await sb.from("photos").select("*",{count:"exact",head:true}).eq("author_id",SESSION.user.id).gte("created_at",new Date().setHours(0,0,0,0));
    m.innerHTML=`<table class="data" style="max-width:520px">
      <tr><td>Имя:</td><td><b>${esc(PROFILE.username)}</b>${roleBadge(PROFILE.role)}</td></tr>
      <tr><td>Роль:</td><td>${{owner:"Владелец",admin:"Администратор",photomod:"Фотомодератор",user:"Пользователь"}[PROFILE.role]}</td></tr>
      <tr><td>Дата регистрации:</td><td>${fmtD(PROFILE.created_at)}</td></tr>
      <tr><td>Индекс загрузки:</td><td><b>${PROFILE.upload_index}</b> ${PROFILE.upload_index<=10?`(лимит в день: ${Math.floor(PROFILE.upload_index)}, сегодня загружено: ${today||0})`:"(без дневного лимита)"}${PROFILE.upload_index>=55?" · прямая публикация":""}</td></tr>
      <tr><td>О себе:</td><td>${esc(PROFILE.about||"")}</td></tr></table>
      <div class="box"><a href="upload.html"><b>Загрузить фото</b></a></div>`;
  }
  if(tab==="journal"){
    const [{ data:photos }, { data:journal }] = await Promise.all([
      sb.from("photos").select(PHOTO_SELECT).eq("author_id",SESSION.user.id).order("created_at",{ascending:false}).limit(100),
      sb.from("upload_journal").select("*").eq("user_id",SESSION.user.id).order("created_at",{ascending:false}).limit(100)]);
    const { data:rm }=await sb.from("remarks").select("id,title");
    const rmap=Object.fromEntries((rm||[]).map(r=>[r.id,r.title]));
    m.innerHTML=`<h4>Мои фотографии</h4><table class="data"><tr><th>Фото</th><th>Статус</th><th>Замечания</th><th>Действия</th></tr>
      ${(photos||[]).map(p=>{ const reasons=(p.status==="rejected"?p.reject_reasons:p.held_reasons)||[];
        return `<tr><td><a href="photo.html?id=${p.id}">#${p.id}</a> ${photoCap(p)}</td><td>${statusBadge(p.status)}</td>
        <td class="small">${reasons.map(r=>esc(rmap[r]||"Фото не подлежит публикации")).join("; ")}</td>
        <td class="small">${p.status==="held"?`<a href="upload.html?fix=${p.id}">Исправить</a>`:""}${p.status==="rejected"?`<a href="photo.html?id=${p.id}">Пересмотр</a>`:""}</td></tr>`;}).join("")}</table>
      <h4>Журнал</h4><table class="data" style="max-width:640px"><tr><th>Дата</th><th>Фото</th><th>Событие</th><th>Индекс</th></tr>
      ${(journal||[]).map(j=>`<tr><td>${fmtDT(j.created_at)}</td><td>${j.photo_id?`<a href="photo.html?id=${j.photo_id}">#${j.photo_id}</a>`:""}</td><td>${esc(j.event)}</td><td>${j.delta>0?"+":""}${j.delta||""}</td></tr>`).join("")}</table>`;
  }
  if(tab==="cities"){
    const { data }=await sb.from("cities").select("*, countries(name)").eq("created_by",SESSION.user.id).order("created_at",{ascending:false});
    m.innerHTML=`<div class="box"><a href="country.html?new=1">Создать город</a></div>
      <table class="data"><tr><th>Город</th><th>Страна</th><th>Статус</th><th>Причина</th></tr>
      ${(data||[]).map(c=>`<tr><td>${c.status==="published"?`<a href="city.html?id=${c.id}">${esc(c.name)}</a>`:esc(c.name)}</td><td>${esc(c.countries?.name||"")}</td>
      <td>${{pending:"На модерации",published:"Опубликован",rejected:"Отклонён"}[c.status]}</td><td class="small">${esc(c.reject_reason||"")}</td></tr>`).join("")}</table>`;
  }
  if(tab==="subs"){
    const [{ data:cities }, { data:models }, { data:depots }, { data:mine }] = await Promise.all([
      sb.from("cities").select("id,name").eq("status","published"), sb.from("models").select("id,name"),
      sb.from("depots").select("id,name,city_id"), sb.from("vehicle_submissions").select("*, cities(name)").eq("user_id",SESSION.user.id).order("created_at",{ascending:false})]);
    m.innerHTML=`<h4>Предложить ТС в базу</h4><div class="box">
      <div class="formrow"><label>Город</label><select id="s_city">${cities.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
      <div class="formrow"><label>Депо</label><select id="s_depot">${depots.map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></div>
      <div class="formrow"><label>Модель</label><select id="s_model">${models.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></div>
      <div class="formrow"><label>Бортовой №</label><input id="s_number" size="12"></div>
      <div class="formrow"><label>Зав.№ / год постройки / поступил / начало работы</label><input id="s_serial" size="8"> <input id="s_built" size="8"> <input id="s_since" size="10"> <input id="s_start" size="10"></div>
      <div class="formrow"><label>Примечание</label><input id="s_note" size="60"></div>
      <button class="btn primary" id="s_send">Отправить заявку</button></div><div id="flash"></div>
      <h4>Мои заявки</h4><table class="data"><tr><th>Дата</th><th>Город</th><th>№</th><th>Статус</th></tr>
      ${(mine||[]).map(s=>`<tr><td>${fmtD(s.created_at)}</td><td>${esc(s.cities?.name||"")}</td><td>${esc(s.payload?.number||"")}</td><td>${s.status}</td></tr>`).join("")}</table>`;
    $("#s_send").onclick=async()=>{
      const payload={depot_id:$("#s_depot").value,model_id:$("#s_model").value,number:$("#s_number").value.trim(),
        serial:$("#s_serial").value,built:$("#s_built").value,since_date:$("#s_since").value,start_date:$("#s_start").value,note:$("#s_note").value};
      if(!payload.number) return flash("Укажите номер",true);
      const { error }=await sb.from("vehicle_submissions").insert({user_id:SESSION.user.id,city_id:+$("#s_city").value,payload});
      if(error) flash(error.message,true); else location.reload();
    };
  }
  if(tab==="vehicle"&&isStaff()){
    const [{ data:cities }, { data:mine }] = await Promise.all([
      sb.from("cities").select("id,name").eq("status","published"),
      sb.from("vehicle_submissions").select("*, cities(name), profiles(username)").eq("status","pending")]);
    m.innerHTML=`<h4>Заявки на ТС (${(mine||[]).length})</h4>
      <table class="data"><tr><th>Автор</th><th>Город</th><th>Данные</th><th></th></tr>
      ${(mine||[]).map(s=>`<tr><td>${esc(s.profiles?.username||"")}</td><td>${esc(s.cities?.name||"")}</td><td class="small">${esc(JSON.stringify(s.payload))}</td>
      <td><button class="btn" onclick="modSub(${s.id},true)">Принять</button> <button class="btn" onclick="modSub(${s.id},false)">Отклонить</button></td></tr>`).join("")}</table>
      <h4>Добавить депо / модель / ТС / галерею</h4><div class="box small">
      <div class="formrow"><label>Депо: город</label><select id="a_city">${cities.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
        <label>вид</label><select id="a_kind">${KINDS.map(([k,n])=>`<option value="${k}">${n}</option>`).join("")}</select>
        <label>название</label><input id="a_dname" size="25"> <button class="btn" id="a_depot">Добавить депо</button></div>
      <div class="formrow"><label>Модель:</label><input id="a_mname" size="25" placeholder="Название"> <select id="a_mkind">${KINDS.map(([k,n])=>`<option value="${k}">${n}</option>`).join("")}</select>
        <input id="a_mman" size="20" placeholder="Производитель"> <button class="btn" id="a_model">Добавить модель</button></div>
      <div class="formrow"><label>Галерея:</label><input id="a_gtitle" size="30" placeholder="Название галереи"> <button class="btn" id="a_gal">Добавить в выбранный город</button></div>
      <div class="formrow"><label>ТС: депо</label><select id="a_vdepot"></select> <label>модель</label><select id="a_vmodel"></select>
        <label>№</label><input id="a_vnum" size="8"> <label>зав.№</label><input id="a_vser" size="8"> <label>постр.</label><input id="a_vbuilt" size="8">
        <label>с...</label><input id="a_vsince" size="10"> <label>статус</label><select id="a_vstatus">${Object.entries(VSTATUS).map(([k,n])=>`<option value="${k}">${n}</option>`).join("")}</select>
        <label>прим.</label><input id="a_vnote" size="25"> <button class="btn primary" id="a_vehicle">Добавить ТС</button></div></div><div id="flash"></div>`;
    const fillAdmin=async()=>{ const cid=+$("#a_city").value;
      const [{ data:ds }, { data:ms }]=await Promise.all([sb.from("depots").select("id,name").eq("city_id",cid),sb.from("models").select("id,name")]);
      $("#a_vdepot").innerHTML=(ds||[]).map(d=>`<option value="${d.id}">${esc(d.name)}</option>`).join("");
      $("#a_vmodel").innerHTML=(ms||[]).map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join(""); };
    $("#a_city").onchange=fillAdmin; fillAdmin();
    window.modSub=async(id,ok)=>{ const { error }=await sb.rpc("moderate_submission",{p_id:id,p_approve:ok}); if(error) flash(error.message,true); else location.reload(); };
    $("#a_depot").onclick=async()=>{ const { error }=await sb.from("depots").insert({city_id:+$("#a_city").value,kind:$("#a_kind").value,name:$("#a_dname").value}); if(error) flash(error.message,true); else fillAdmin(); };
    $("#a_model").onclick=async()=>{ const { error }=await sb.from("models").insert({name:$("#a_mname").value,kind:$("#a_mkind").value,manufacturer:$("#a_mman").value}); if(error) flash(error.message,true); else fillAdmin(); };
    $("#a_gal").onclick=async()=>{ const { error }=await sb.from("galleries").insert({city_id:+$("#a_city").value,title:$("#a_gtitle").value,created_by:SESSION.user.id}); if(error) flash(error.message,true); else flash("Галерея добавлена"); };
    $("#a_vehicle").onclick=async()=>{ const { error }=await sb.from("vehicles").insert({city_id:+$("#a_city").value,depot_id:+$("#a_vdepot").value||null,model_id:+$("#a_vmodel").value,
      number:$("#a_vnum").value,serial:$("#a_vser").value,built:$("#a_vbuilt").value,since_date:$("#a_vsince").value,status:$("#a_vstatus").value,note:$("#a_vnote").value});
      if(error) flash(error.message,true); else flash("ТС добавлено"); };
  }
};

// ---------- МОДЕРАЦИЯ ГОРОДОВ ----------
PAGES.citymod = async () => {
  if(!isStaff()){ $("#content").innerHTML='<div class="flash err">Только администрация.</div>'; return; }
  const { data }=await sb.from("cities").select("*, profiles(username), countries(name)").eq("status","pending").order("created_at");
  $("#content").innerHTML=`<h1>Модерация городов · ${(data||[]).length}</h1>
    ${(data||[]).map(c=>`<div class="box"><b>${esc(c.name)}</b> (${esc(c.countries?.name||"")}${c.region?", "+esc(c.region):""})
    <div class="small">Виды: ${c.kinds.map(kindName).join(", ")} · автор: ${esc(c.profiles?.username||"")} · ${fmtDT(c.created_at)}</div>
    ${c.description?`<div class="small">${esc(c.description)}</div>`:""}
    <button class="btn primary" onclick="modCity(${c.id},true)">Опубликовать для всех</button>
    <button class="btn" onclick="modCity(${c.id},false)">Отклонить</button></div>`).join("")||'<div class="muted">Нет городов на модерации</div>'}<div id="flash"></div>`;
  window.modCity=async(id,ok)=>{ const reason=ok?null:prompt("Причина отклонения:"); const { error }=await sb.rpc("moderate_city",{p_city:id,p_approve:ok,p_reason:reason}); if(error) flash(error.message,true); else location.reload(); };
};

// ---------- РЕДКОЛЛЕГИЯ / РОЛИ ----------
PAGES.admin = async () => {
  const { data }=await sb.from("profiles").select("id,username,role,created_at").order("username");
  const groups={owner:"Руководство (владелец)",admin:"Администраторы",photomod:"Фотомодераторы"};
  let h=`<h1>Редколлегия</h1>`;
  for(const [r,title] of Object.entries(groups)){
    h+=`<h4>${title}</h4>${(data||[]).filter(p=>p.role===r).map(p=>`<div>• <a href="author.html?id=${p.id}"><b>${esc(p.username)}</b></a></div>`).join("")||'<div class="muted small">—</div>'}`;
  }
  if(PROFILE?.role==="owner"){
    h+=`<h4>Управление ролями (только владелец)</h4><table class="data" style="max-width:640px"><tr><th>Пользователь</th><th>Роль</th><th></th></tr>
    ${(data||[]).filter(p=>p.role!=="owner").map(p=>`<tr><td>${esc(p.username)}</td>
      <td><select id="r_${p.id}">${["user","photomod","admin"].map(r=>`<option value="${r}" ${p.role===r?"selected":""}>${{user:"пользователь",photomod:"фотомодератор",admin:"админ"}[r]}</option>`).join("")}</select></td>
      <td><button class="btn" onclick="setRole('${p.id}')">Сохранить</button></td></tr>`).join("")}</table><div id="flash"></div>`;
  }
  $("#content").innerHTML=h;
  window.setRole=async uid=>{ const { error }=await sb.rpc("set_role",{p_user:uid,p_role:$("#r_"+uid).value}); if(error) flash(error.message,true); else location.reload(); };
};

// ---------- ПРОФИЛЬ ----------
PAGES.author = async () => {
  const id=q("id");
  const [{ data:p }, { data:photos }] = await Promise.all([
    sb.from("profiles").select("*, cities(name)").eq("id",id).single(),
    sb.from("photos").select(PHOTO_SELECT).eq("author_id",id).in("status",["published","conditional"]).order("published_at",{ascending:false}).limit(24)]);
  if(!p){ $("#content").innerHTML="Пользователь не найден"; return; }
  const rating=(photos||[]).reduce((s,x)=>s+(x.rating||0),0);
  $("#content").innerHTML=`<h1>${esc(p.username)}${roleBadge(p.role)}</h1>
    <table class="data" style="max-width:460px">
    <tr><td>Дата регистрации:</td><td>${fmtD(p.created_at)}</td></tr>
    ${p.cities?`<tr><td>Город:</td><td>${esc(p.cities.name)}</td></tr>`:""}
    ${p.gender?`<tr><td>Пол:</td><td>${esc(p.gender)}</td></tr>`:""}
    <tr><td>Рейтинг:</td><td>фото <b>${rating>0?"+":""}${rating}</b></td></tr>
    <tr><td>Роль:</td><td>${{owner:"Владелец",admin:"Администратор",photomod:"Фотомодератор",user:"Пользователь"}[p.role]}</td></tr>
    ${p.about?`<tr><td>О себе:</td><td>${esc(p.about)}</td></tr>`:""}</table>
    <h4>Последние фотографии</h4><div class="thumbs">${(photos||[]).map(x=>thumb(x)).join("")||'<div class="muted">Нет фотографий</div>'}</div>`;
};

// ---------- ПОИСК ----------
PAGES.search = async () => {
  const t=q("t")||"photos", qs=q("q")||"";
  $("#content").innerHTML=`<h1>Поиск</h1><div class="filters">${{photos:"Фотографии",vehicles:"ТС",comments:"Комментарии",authors:"Авторы"}[t]}</div>
    <form class="box"><input type="hidden" name="t" value="${t}"><input name="q" size="40" value="${esc(qs)}"> <button class="btn">Найти</button></form><div id="res"></div>`;
  if(!qs) return;
  const m=$("#res");
  if(t==="photos"){ const { data }=await sb.from("photos").select(PHOTO_SELECT).in("status",["published","conditional"]).or(`place.ilike.%${qs}%,route.ilike.%${qs}%,note.ilike.%${qs}%`).limit(60);
    m.innerHTML=`<div class="thumbs">${(data||[]).map(p=>thumb(p)).join("")||"Ничего не найдено"}</div>`; }
  if(t==="vehicles"){ const { data }=await sb.from("vehicles").select("*, cities(name), models(name)").ilike("number",`%${qs}%`).limit(100);
    m.innerHTML=`<table class="data"><tr><th>№</th><th>Модель</th><th>Город</th></tr>${(data||[]).map(v=>`<tr class="st-${v.status}"><td><a href="vehicle.html?id=${v.id}">${esc(v.number)}</a></td><td>${esc(v.models?.name||"")}</td><td>${esc(v.cities?.name||"")}</td></tr>`).join("")}</table>`; }
  if(t==="comments"){ const { data }=await sb.from("comments").select("*, profiles(username)").ilike("text",`%${qs}%`).limit(60);
    m.innerHTML=(data||[]).map(c=>`<div class="comment"><b>${esc(c.profiles?.username||"")}</b> · <a href="photo.html?id=${c.photo_id}">к фото</a><div>${esc(c.text)}</div></div>`).join("")||"Ничего не найдено"; }
  if(t==="authors"){ const { data }=await sb.from("profiles").select("id,username,role").ilike("username",`%${qs}%`).limit(60);
    m.innerHTML=(data||[]).map(p=>`<div><a href="author.html?id=${p.id}">${esc(p.username)}</a>${roleBadge(p.role)}</div>`).join("")||"Ничего не найдено"; }
};

// ---------- ПРАВИЛА (тексты свои, механика как на оригинале) ----------
PAGES.rules = async () => {
  const p=q("p")||"main";
  const tabs={main:"Правила сайта",pub:"Критерии отбора фотографий",reasons:"Замечания к фотографиям",index:"Как рассчитывается индекс загрузки"};
  let body="";
  if(p==="main") body=`<div class="box">OpenTransportTable — некоммерческая база данных и фотогалерея городского электротранспорта. Города создают пользователи; после проверки администрацией город публикуется для всех. Загружая фото, вы подтверждаете, что являетесь автором либо имеете разрешение автора. Запрещены оскорбления, флуд, политика, реклама и чужие материалы без разрешения. Комментарии и оценки доступны зарегистрированным пользователям. Администрация может ограничить доступ при нарушениях.</div>`;
  if(p==="pub") body=`<div class="box">Принимаются фотографии трамваев, троллейбусов, метро, монорельса, фуникулёров, транслора, муверов, маглева, электробусов и их инфраструктуры. Фото должно быть чётким, с ровным горизонтом, нормальной экспозицией; ТС помещается в кадр целиком (включая штанги и пантограф), не загороджено и по возможности не загрязнено. Рекомендуемая ширина — от 1024 px. Решение принимается коллективно: три голоса фотомодераторов по шкалам «Информационная ценность» и «Качество и красота». И+К+ и И−К+ — публикация; И+К− — условная публикация; И−К− — отклонение. Если два модератора поставили одинаковые оценки, решение принимается сразу.</div>`;
  if(p==="index") body=`<div class="box">Индекс загрузки: при регистрации — 5, минимум — 1, максимум — 60. Публикация авторского фото: И+ +0.5, И− +0.2; неавторское +0.1; условная публикация — 0. Отклонения за 30 дней: первое — без штрафа, 2–3-е — −1, 4–5-е — −3, 6-е и далее — −7 (не ниже 1). Отказ от исправления задержанного фото — −1. При индексе ≤10 действует дневной лимит, равный индексу. При индексе ≥55 — прямая публикация с постмодерацией. Пересмотр отклонённого фото при публикации даёт дополнительные +0.5.</div>`;
  if(p==="reasons"){ const { data }=await sb.from("remarks").select("*").order("id");
    body=(data||[]).map(r=>`<h4>${esc(r.title)}</h4><div class="small"><b>Возможность исправления:</b> ${esc(r.fixable||"")}<br>${esc(r.brief||"")}</div>`).join(""); }
  $("#content").innerHTML=`<h1>Правила сайта</h1><div class="filters">${Object.entries(tabs).map(([k,n])=>k===p?`<b>${n}</b>`:`<a href="rules.html?p=${k}">${n}</a>`).join(" · ")}</div>${body}`;
};

// ---------- НОВОСТИ / ИЗМЕНЕНИЯ БД ----------
PAGES.news = async () => {
  const site=q("site");
  let req=sb.from("news").select("*, cities(name,id)").order("created_at",{ascending:false}).limit(100);
  if(site) req=req.eq("kind","site");
  const { data }=await req;
  $("#content").innerHTML=`<h1>${site?"Новости сайта":"Новости и хронология"}</h1>
    ${(data||[]).map(n=>`<div style="margin:8px 0"><b>${n.cities?`<a href="city.html?id=${n.city_id}">${esc(n.cities.name)}</a>, `:""}${fmtD(n.created_at)}</b><br>${esc(n.text)}</div>`).join("")||'<div class="muted">Нет новостей</div>'}
    ${isStaff()?`<h4>Добавить новость</h4><div class="box"><select id="n_kind"><option value="site">Новость сайта</option><option value="city">Хронология города</option></select>
    <input id="n_city" size="6" placeholder="ID города"> <input id="n_text" size="60" placeholder="Текст"> <button class="btn primary" id="n_send">Добавить</button></div><div id="flash"></div>`:""}`;
  const b=$("#n_send"); if(b) b.onclick=async()=>{ const { error }=await sb.from("news").insert({kind:$("#n_kind").value,city_id:+$("#n_city").value||null,text:$("#n_text").value,created_by:SESSION.user.id}); if(error) flash(error.message,true); else location.reload(); };
};
PAGES.changes = async () => {
  const { data }=await sb.from("db_changes").select("*, profiles(username), cities(name,id)").order("created_at",{ascending:false}).limit(150);
  $("#content").innerHTML=`<h1>Изменения в базе данных</h1><table class="data"><tr><th>Дата</th><th>Кто</th><th>Город</th><th>Изменение</th></tr>
    ${(data||[]).map(c=>`<tr><td>${fmtDT(c.created_at)}</td><td>${esc(c.profiles?.username||"")}</td><td>${c.cities?`<a href="city.html?id=${c.city_id}">${esc(c.cities.name)}</a>`:""}</td><td>${esc(c.description)}</td></tr>`).join("")||'<tr><td colspan="4" class="muted">Пока пусто</td></tr>'}</table>`;
};

// ---------- ВХОД / РЕГИСТРАЦИЯ ----------
PAGES.login = () => {
  $("#content").innerHTML=`<h1>Вход на сайт</h1><div class="box" style="max-width:360px">
    <div class="formrow"><label>E-mail</label><input id="l_email" type="email" size="30"></div>
    <div class="formrow"><label>Пароль</label><input id="l_pass" type="password" size="30"></div>
    <button class="btn primary" id="l_send">Войти</button> · <a href="register.html">Регистрация</a></div><div id="flash"></div>`;
  $("#l_send").onclick=async()=>{ const { error }=await sb.auth.signInWithPassword({email:$("#l_email").value,password:$("#l_pass").value});
    if(error) flash(error.message,true); else location.href="index.html"; };
};
PAGES.register = () => {
  $("#content").innerHTML=`<h1>Регистрация</h1>
    <div class="box small">Регистрируясь, вы принимаете <a href="rules.html">Правила сайта</a>. Первый зарегистрированный пользователь становится владельцем проекта.</div>
    <div class="box" style="max-width:360px">
    <div class="formrow"><label>Имя пользователя *</label><input id="r_name" size="30"></div>
    <div class="formrow"><label>E-mail *</label><input id="r_email" type="email" size="30"></div>
    <div class="formrow"><label>Пароль *</label><input id="r_pass" type="password" size="30"></div>
    <div class="formrow"><label><input type="checkbox" id="r_agree"> Я ознакомился с правилами и принимаю их</label></div>
    <button class="btn primary" id="r_send">Зарегистрироваться</button></div><div id="flash"></div>`;
  $("#r_send").onclick=async()=>{
    if(!$("#r_agree").checked) return flash("Необходимо принять правила",true);
    const { error }=await sb.auth.signUp({email:$("#r_email").value,password:$("#r_pass").value,options:{data:{username:$("#r_name").value.trim()}}});
    if(error) flash(error.message,true);
    else flash("Регистрация выполнена. Если включено подтверждение e-mail — проверьте почту, затем войдите.");
  };
};