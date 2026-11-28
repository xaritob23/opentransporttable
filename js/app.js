"use strict";
/* OpenTransportTable — движок сайта. Рендер немедленный, авторизация и БД — в фоне с таймаутом. */
(function(){
const RAW = window.CFG || {};
const CFG = Object.assign({SUPABASE_URL:"",SUPABASE_ANON_KEY:"",UPLOAD_URL:"",PAGE:30}, RAW, JSON.parse(localStorage.getItem("ott_cfg")||"{}"));
const configured = () => CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && !/YOURPROJECT|YOUR_ANON/i.test(CFG.SUPABASE_URL+CFG.SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const Q = n => new URLSearchParams(location.search).get(n) || "";
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
const pick=a=>a[rnd(0,a.length-1)];
const KINDS=[["tram","Трамвай"],["troll","Троллейбус"],["metro","Метрополитен"],["monorail","Монорельс"],["funicular","Фуникулёр"],["glt","Транслор"],["agt","Мувер (АТН)"],["maglev","Маглев"],["ebus","Электробус"]];
const kindName=k=>(KINDS.find(x=>x[0]===k)||["","Прочее"])[1];
const VSTATUS={operating:"Эксплуатируется",never:"Не был в эксплуатации в этом городе",stopped:"Не эксплуатируется",withdrawn:"Выведен из эксплуатации / ожидание исключения",scrapped:"Списан",unknown:"Местонахождение и судьба неизвестны",modernized:"КВР/модернизация (смена модели)",renumbered:"Перенумерован/передан в пределах города",transferred:"Передан в другой город",plate:"Смена госномера (в пределах предприятия)"};
const PSTATUS={queue:"В очереди",held:"Задержано",published:"Опубликовано",conditional:"Опубликовано условно",rejected:"Отклонено"};
const MONTHS=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const WD=["воскресенье","понедельник","вторник","среда","четверг","пятница","суббота"];
const REMARKS=["Не указан автор/источник","В профиле ТС уже достаточно снимков в таком ракурсе","Вы не автор этого фото","Дата не указана или ошибочная","Завален горизонт","Малоинформативно","Не отвечает тематике сайта","Неверно указан бортовой номер","Неверно указан ракурс","Недостаточно резкое","Недоэкспонировано","Неудачная компоновка кадра","Неудачное освещение","Низкая детализация","Объект съёмки не в фокусе","Пересвечено","Посторонние предметы/люди в кадре","Равноценные фото ТС уже есть","Сильные шумы","Смазано","Транспортное средство не целиком","Фотография слишком маленькая","Чрезмерная обработка","Это фото уже опубликовано"];
const p2=n=>String(n).padStart(2,"0");
const fmtD=ts=>{if(!ts)return"—";const d=new Date(ts);return p2(d.getDate())+"."+p2(d.getMonth()+1)+"."+d.getFullYear()};
const fmtDT=ts=>{if(!ts)return"—";const d=new Date(ts);return fmtD(ts)+" "+p2(d.getHours())+":"+p2(d.getMinutes())};
const shotText=(y,m,d)=>{if(!y)return"";if(m&&d)return d+" "+MONTHS[m-1]+" "+y+" г., "+WD[new Date(y,m-1,d).getDay()];if(m)return MONTHS[m-1][0].toUpperCase()+MONTHS[m-1].slice(1)+" "+y+" г.";return y+" г."};

/* ---------- визуальные дополнения (без правки css) ---------- */
const css=document.createElement("style");
css.textContent=`
#ott_toasts{position:fixed;right:14px;bottom:14px;z-index:9999;display:flex;flex-direction:column;gap:8px}
.ott_toast{background:#fff;border:1px solid #bbb;border-left:4px solid #0b57a4;padding:9px 13px;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:330px;font:11px Verdana;color:#111}
.ott_toast.err{border-left-color:#d92b2b}.ott_toast.ok{border-left-color:#2f9e44}
body.dark .ott_toast{background:#202730;color:#dfe5ea;border-color:#39424c}
.ott_badge{font-size:10px;padding:2px 8px;border-radius:20px;border:1px solid #bbb;background:#eee;color:#555;margin-right:6px}
.ott_badge.live{border-color:#2f9e44;color:#2f9e44}
body.dark .ott_badge{background:#242b34;color:#93a0ac;border-color:#39424c}
#ott_drawer{position:fixed;top:0;right:-540px;width:520px;max-width:94vw;height:100vh;background:#fff;border-left:1px solid #bbb;box-shadow:-8px 0 30px rgba(0,0,0,.2);z-index:9998;transition:right .26s ease;overflow-y:auto;padding:16px;font:11px Verdana}
#ott_drawer.open{right:0}
body.dark #ott_drawer{background:#1c2229;color:#dfe5ea;border-color:#39424c}
#ott_scrim{position:fixed;inset:0;background:rgba(10,16,24,.5);z-index:9997;opacity:0;pointer-events:none;transition:opacity .24s}
#ott_scrim.on{opacity:1;pointer-events:auto}
.ott_kpi{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}
.ott_kpi div{flex:1;min-width:120px;border:1px solid #ccc;border-radius:6px;padding:8px 11px;background:#fafafa}
.ott_kpi b{display:block;font-size:19px;color:#0b57a4}
body.dark .ott_kpi div{background:#242b34;border-color:#39424c}
.ott_toolbar{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:8px 0}
.thumb{transition:transform .16s,box-shadow .16s}
.thumb:hover{transform:translateY(-3px);box-shadow:0 8px 20px rgba(0,0,0,.16)}
*{scrollbar-width:thin;scrollbar-color:#0b57a4 #e6e8eb}
*::-webkit-scrollbar{width:10px;height:10px}*::-webkit-scrollbar-track{background:#e6e8eb}
*::-webkit-scrollbar-thumb{background:linear-gradient(#0b57a4,#083a6e);border-radius:6px;border:2px solid #e6e8eb}
*::-webkit-scrollbar-thumb:hover{background:#d92b2b}
body.dark *::-webkit-scrollbar-track{background:#242b34}body.dark *::-webkit-scrollbar-thumb{border-color:#242b34}
`;
document.head.appendChild(css);
const tw=document.createElement("div");tw.id="ott_toasts";document.body.appendChild(tw);
const dr=document.createElement("div");dr.id="ott_drawer";document.body.appendChild(dr);
const sc=document.createElement("div");sc.id="ott_scrim";document.body.appendChild(sc);
sc.onclick=()=>closeDrawer();
function toast(msg,type,undo){const t=document.createElement("div");t.className="ott_toast "+(type||"");t.innerHTML=esc(msg)+(undo?' <a href="#" style="margin-left:8px;font-weight:bold">Отменить</a>':"");tw.appendChild(t);if(undo)t.querySelector("a").onclick=e=>{e.preventDefault();undo();t.remove();toast("Действие отменено","ok")};setTimeout(()=>t.remove(),undo?8000:4200)}
function flash(msg,err){const el=$("#flash");if(el){el.innerHTML='<div class="flash'+(err?" err":"")+'">'+esc(msg)+"</div>";setTimeout(()=>{el.innerHTML=""},6000)}else toast(msg,err?"err":"ok")}
function openDrawer(html){dr.innerHTML='<div style="text-align:right;margin-bottom:8px"><button class="btn" onclick="OTT.closeDrawer()">✕ Закрыть</button></div>'+html;dr.classList.add("open");sc.classList.add("on")}
function closeDrawer(){dr.classList.remove("open");sc.classList.remove("on")}

/* ---------- генератор изображений ПС ---------- */
function mul(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function svgPhoto(seed,kind,num){
  const r=mul(seed*7919+13);
  const skies=[["#7fb2e5","#dceaf7"],["#f2b26b","#f7e3c8"],["#8d99ae","#dfe3ea"],["#5b7fa6","#c9d8ea"],["#e88f67","#f6d9c4"]];
  const sk=skies[Math.floor(r()*skies.length)];
  const cols=["#c62828","#1565c0","#2e7d32","#ef6c00","#6a1b9a","#00838f","#ad1457","#37474f"];
  const bc=cols[Math.floor(r()*cols.length)];
  let b="";for(let i=0;i<9;i++){const w=90+r()*90,h=140+r()*220,x=i*150-40;b+='<rect x="'+x+'" y="'+(560-h)+'" width="'+w+'" height="'+h+'" fill="hsl('+(210+r()*40)+','+(8+r()*14)+'%,'+(38+r()*22)+'%)"/>';for(let wy=560-h+16;wy<540;wy+=26)for(let wx=x+10;wx<x+w-14;wx+=24)if(r()>.4)b+='<rect x="'+wx+'" y="'+wy+'" width="12" height="14" fill="rgba(255,235,170,'+(.25+r()*.5)+')"/>'}
  const troll=kind==="troll"||kind==="ebus";
  const wires=troll?'<path d="M0 150 Q 640 120 1280 150" stroke="#333" fill="none" stroke-width="3"/><path d="M0 190 Q 640 160 1280 190" stroke="#333" fill="none" stroke-width="3"/>':'<line x1="0" y1="140" x2="1280" y2="140" stroke="#444" stroke-width="3"/>';
  const poles=troll?'<line x1="700" y1="330" x2="830" y2="165" stroke="#222" stroke-width="5"/><line x1="740" y1="330" x2="880" y2="185" stroke="#222" stroke-width="5"/>':'<path d="M640 320 L700 250 L760 320 M700 250 L700 150" stroke="#222" stroke-width="6" fill="none"/>';
  const rails=troll?"":'<rect x="0" y="640" width="1280" height="8" fill="#6b6f76"/><rect x="0" y="676" width="1280" height="8" fill="#6b6f76"/>';
  let win="";for(let i=0;i<7;i++)win+='<rect x="'+(330+i*92)+'" y="380" width="70" height="62" rx="6" fill="#bfe3f2" stroke="#222" stroke-width="3"/>';
  const s='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+sk[0]+'"/><stop offset="1" stop-color="'+sk[1]+'"/></linearGradient><filter id="n"><feTurbulence baseFrequency=".9" numOctaves="2" opacity=".05"/></filter></defs><rect width="1280" height="800" fill="url(#s)"/><circle cx="'+(180+r()*900)+'" cy="120" r="46" fill="#fff6d8" opacity=".9"/>'+b+'<rect y="560" width="1280" height="240" fill="#565b63"/><rect y="560" width="1280" height="26" fill="#7d838c"/>'+rails+wires+'<g>'+poles+'<rect x="300" y="350" width="700" height="220" rx="26" fill="'+bc+'" stroke="#1a1a1a" stroke-width="5"/><rect x="300" y="470" width="700" height="26" fill="rgba(255,255,255,.85)"/>'+win+'<rect x="930" y="380" width="52" height="120" rx="8" fill="#9fd4ea" stroke="#222" stroke-width="3"/><rect x="316" y="380" width="40" height="120" rx="8" fill="#9fd4ea" stroke="#222" stroke-width="3"/><circle cx="420" cy="580" r="34" fill="#222"/><circle cx="420" cy="580" r="15" fill="#888"/><circle cx="860" cy="580" r="34" fill="#222"/><circle cx="860" cy="580" r="15" fill="#888"/><rect x="600" y="362" width="120" height="26" rx="5" fill="#111"/><text x="660" y="381" font-family="Arial" font-size="19" fill="#ffd54f" text-anchor="middle" font-weight="bold">'+esc(num)+'</text><circle cx="318" cy="540" r="9" fill="#ffe082"/><circle cx="982" cy="540" r="9" fill="#ef5350"/></g><rect width="1280" height="800" filter="url(#n)" opacity=".5"/></svg>';
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s);
}

/* ---------- хранилище ---------- */
const KEY="ott_store_v1";
let S=null,SESSION=null,SB=null,MODE="demo";
function seed(){
  const users=[
    {id:"u1",username:"Администратор",pass:"owner123",role:"owner",city:"Москва",gender:"мужской",about:"Владелец проекта.",idx:60,created:Date.now()-864e5*400},
    {id:"u2",username:"Фотомод",pass:"mod123",role:"photomod",city:"Пермь",gender:"",about:"Рассматриваю фотографии.",idx:22,created:Date.now()-864e5*300},
    {id:"u3",username:"Автор",pass:"user123",role:"user",city:"Москва",gender:"мужской",about:"Снимаю трамваи.",idx:5,created:Date.now()-864e5*90},
    {id:"u4",username:"TramSpotter",pass:"user123",role:"user",city:"Санкт-Петербург",gender:"",about:"",idx:14,created:Date.now()-864e5*200},
    {id:"u5",username:"TrollFan",pass:"user123",role:"user",city:"Пермь",gender:"",about:"",idx:9,created:Date.now()-864e5*150}
  ];
  const cities=[
    {id:1,name:"Москва",country:"Россия",region:"Центральный",kinds:["tram","troll","metro","ebus"],status:"published",by:"u1",created:Date.now()-864e5*380,published:Date.now()-864e5*379,desc:"Крупнейшая сеть городского электротранспорта страны."},
    {id:2,name:"Санкт-Петербург",country:"Россия",region:"Северо-Западный",kinds:["tram","troll","metro"],status:"published",by:"u1",created:Date.now()-864e5*370,published:Date.now()-864e5*369,desc:"Одна из крупнейших трамвайных сетей мира."},
    {id:3,name:"Пермь",country:"Россия",region:"Приволжский",kinds:["tram","troll"],status:"published",by:"u4",created:Date.now()-864e5*200,published:Date.now()-864e5*198,desc:"Трамвай и троллейбус на обоих берегах Камы."},
    {id:4,name:"Новый Уренгой",country:"Россия",region:"Уральский",kinds:["troll"],status:"pending",by:"u3",created:Date.now()-864e5*2,desc:"Предложена троллейбусная система."}
  ];
  const depots=[
    {id:1,city:1,kind:"tram",name:"Трамвайное депо имени Апакова",closed:false,addr:"улица Шаболовка, 9",routes:"Т1, Т2, 5",desc:"Открыто в 1909 году как Замоскворецкий парк."},
    {id:2,city:1,kind:"tram",name:"Краснопресненское депо",closed:false,addr:"улица Зорге, 15",routes:"10, 15, 21",desc:""},
    {id:3,city:1,kind:"troll",name:"1-й троллейбусный парк",closed:true,addr:"Головановский переулок",routes:"—",desc:"Открыт в 1935 году, первый в СССР."},
    {id:4,city:2,kind:"tram",name:"Трамвайный парк №3",closed:false,addr:"Лермонтовский проспект, 45",routes:"6, 40, 100",desc:""},
    {id:5,city:2,kind:"troll",name:"Троллейбусный парк №1",closed:false,addr:"Кушелевская дорога",routes:"1, 3, 7",desc:""},
    {id:6,city:3,kind:"tram",name:"Мотовилихинское депо",closed:false,addr:"улица Милиционера Власова",routes:"5, 8, 11, 12",desc:""},
    {id:7,city:3,kind:"troll",name:"Троллейбусное депо",closed:false,addr:"улица Героев Хасана",routes:"1, 4, 5",desc:""}
  ];
  const models=[
    {id:1,kind:"tram",name:"71-605 (КТМ-5М3)",man:"УКВЗ"},{id:2,kind:"tram",name:"Tatra T3SU",man:"ČKD Tatra"},
    {id:3,kind:"tram",name:"71-911ЕМ «Львёнок»",man:"БКМ"},{id:4,kind:"tram",name:"71-623-00",man:"УКВЗ"},
    {id:5,kind:"troll",name:"ЗиУ-682В-012 [В0А]",man:"ЗиУ"},{id:6,kind:"troll",name:"БКМ 321",man:"БКМ"},
    {id:7,kind:"troll",name:"МАЗ-203Т70",man:"МАЗ"},{id:8,kind:"metro",name:"81-717.5М (МВМ)",man:"Метровагонмаш"},
    {id:9,kind:"ebus",name:"КамАЗ-6282",man:"КамАЗ"}
  ];
  const vehicles=[];let vid=1;
  const sts=["operating","operating","operating","operating","stopped","withdrawn","scrapped","transferred","renumbered","unknown","modernized","never","plate"];
  const pur=["passenger","passenger","passenger","service","museum"];
  [[1,1,1,1000],[1,2,2,1500],[2,4,1,3400],[2,4,2,2100],[3,6,3,2040],[3,6,1,500],[1,3,5,2100],[2,5,6,1500],[3,7,7,300]].forEach(function(g){
    for(let i=0;i<9;i++){const st=sts[(vid*3+i)%sts.length];
      vehicles.push({id:vid,city:g[0],depot:g[1],model:g[2],number:String(g[3]+i),serial:String(10000+vid*37),built:String(1978+(vid*7)%46),
        since:"0"+((vid%9)+1)+".20"+(10+(vid%15)),start:"20"+(10+(vid%15)),withdrawn:(st==="withdrawn"||st==="scrapped")?"20"+(18+(vid%7)):"",
        scrapped:st==="scrapped"?"20"+(20+(vid%5)):"",status:st,purpose:pur[vid%pur.length],
        note:st==="transferred"?"До 05.20"+(15+(vid%8))+" — другой город":st==="renumbered"?"До 20"+(16+(vid%8))+" — "+(g[3]+i+40):"",history:""});vid++}
  });
  const places=["Улица Пушкина","Проспект Мира","Кольцо «Улица Власова»","Электродепо","Станция «Сокол»","Набережная","Площадь Победы","Улица Шаболовка"];
  const photos=[];
  for(let i=1;i<=22;i++){
    const v=vehicles[(i*5)%vehicles.length];
    const st=i<=15?"published":i<=17?"conditional":i<=20?"queue":i===21?"held":"rejected";
    const y=2024+(i%3),m=1+(i%12),d=1+(i%27);
    photos.push({id:i,author:users[2+(i%3)].id,city:v.city,vehicle:v.id,gallery:null,bind:i%7===0?"secondary":"main",
      url:svgPhoto(i,v.model<=4?"tram":"troll",v.number),route:i%3?String(1+(i%12)):"",place:places[i%places.length],
      shot:shotText(y,m,d),y:y,m:m,d:d,angle:pick(["↖","↑","↗","←","→"]),note:i%4===0?"Первый день на линии после окраски.":"",
      notAuthor:i%9===0,source:i%9===0?"Архив депо":"",license:"Copyright ©",status:st,views:rnd(20,1800),rating:rnd(-2,40),
      exif:{"Производитель камеры":pick(["Canon","Nikon","Apple","Sony"]),"Модель камеры":pick(["EOS 2000D","iPhone 14 Pro","D5600","α6400"]),"Выдержка":pick(["1/250 с","1/500 с","1/125 с"]),"ISO":pick([100,200,400,640]),"Фокусное расстояние":pick(["35 мм","50 мм","85 мм"])},
      created:Date.now()-864e5*(23-i),published:(st==="published"||st==="conditional")?Date.now()-864e5*(23-i)+36e5:null,
      reasons:st==="rejected"?[7,15]:st==="held"?[10]:[],votes:[],comments:[]});
  }
  photos[3].comments=[{id:1,author:"u4",text:"Отличный кадр, свет удачный.",rating:5,created:Date.now()-864e5*3,parent:null},{id:2,author:"u5",text:"А что за маршрут?",rating:1,created:Date.now()-864e5*2,parent:null}];
  photos[0].comments=[{id:3,author:"u3",text:"Классика!",rating:3,created:Date.now()-864e5*5,parent:null}];
  const news=[
    {id:1,kind:"city",city:3,text:"Доставлены первые два кузова трамваев БКМ Т701.",created:Date.now()-864e5*5,by:"u1"},
    {id:2,kind:"city",city:1,text:"На маршрут Т2 вышли новые «Львята».",created:Date.now()-864e5*9,by:"u1"},
    {id:3,kind:"site",city:null,text:"OpenTransportTable запущен. Города создают пользователи.",created:Date.now()-864e5*12,by:"u1"},
    {id:4,kind:"city",city:2,text:"Обновлена контактная сеть на Лермонтовском.",created:Date.now()-864e5*15,by:"u1"}
  ];
  const galleries=[{id:1,city:1,title:"Москва — виды с высоты",desc:"Панорамы и съёмка с крыш.",by:"u1"},{id:2,city:3,title:"Пермь — инфраструктура",desc:"Пути, кольца, депо.",by:"u1"}];
  return {users:users,cities:cities,depots:depots,models:models,vehicles:vehicles,photos:photos,news:news,galleries:galleries,
    journal:[],subs:[],changes:[{id:1,by:"u1",city:1,text:"Добавлено ТС № 1000",created:Date.now()-864e5*30}],ratings:{},cratings:{},
    seq:{city:5,depot:8,model:10,vehicle:vid,photo:23,news:5,gallery:3,comment:4}};
}
function load(){try{S=JSON.parse(localStorage.getItem(KEY))||seed()}catch(e){S=seed()}if(!S.seq)S=seed();save()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
load();
SESSION=localStorage.getItem("ott_session");if(SESSION&&!S.users.some(u=>u.id===SESSION))SESSION=null;
const U=id=>S.users.find(u=>u.id===id)||{username:"—",role:"user",idx:5,created:Date.now()};
const me=()=>SESSION?S.users.find(u=>u.id===SESSION):null;
const isStaff=()=>{const u=me();return !!u&&(u.role==="owner"||u.role==="admin")};
const canMod=()=>{const u=me();return !!u&&["owner","admin","photomod"].indexOf(u.role)>=0};
const city=id=>S.cities.find(c=>c.id===+id);
const veh=id=>S.vehicles.find(v=>v.id===+id);
const model=id=>S.models.find(m=>m.id===+id)||{name:"—",kind:"tram",man:""};
const depot=id=>S.depots.find(d=>d.id===+id);
const photo=id=>S.photos.find(p=>p.id===+id);
const pub=()=>S.photos.filter(p=>p.status==="published"||p.status==="conditional");
const roleBadge=r=>r==="owner"?" 👑":r==="admin"?" ⭐":r==="photomod"?" 📷":"";
const statusBadge=s=>'<span class="status '+s+'">'+(PSTATUS[s]||s)+"</span>";
function logChange(cid,text){S.changes.unshift({id:Date.now()+Math.random(),by:SESSION,city:cid,text:text,created:Date.now()})}
function journal(uid,pid,event,delta){S.journal.unshift({user:uid,photo:pid,event:event,delta:delta||0,created:Date.now()})}

/* ---------- каркас ---------- */
function layout(){
  const km=KINDS.map(k=>'<li><a href="models.html?t='+k[0]+'">'+k[1]+"</a></li>").join("");
  const cm=KINDS.map(k=>'<li><a href="country.html?t='+k[0]+'">'+k[1]+"</a></li>").join("");
  const hdr=$("#hdr");
  if(hdr)hdr.innerHTML=
  '<div class="top"><a class="logo" href="index.html"><svg viewBox="0 0 46 34"><rect x="6" y="8" width="34" height="18" rx="3" fill="#0b57a4"/><rect x="9" y="11" width="7" height="6" fill="#fff"/><rect x="18" y="11" width="7" height="6" fill="#fff"/><rect x="27" y="11" width="7" height="6" fill="#fff"/><circle cx="13" cy="28" r="3" fill="#333"/><circle cx="33" cy="28" r="3" fill="#333"/><path d="M18 8 L23 2 L28 8" stroke="#0b57a4" fill="none" stroke-width="2"/></svg>OpenTransportTable</a>'+
  '<div class="tagline">Городской электротранспорт<br>База данных / Фотогалерея</div><div class="userbox" id="userbox"></div></div>'+
  '<ul class="menu">'+
  '<li><a href="country.html">База вагонов и ТС ▾</a><ul><li><a href="models.html">Модели ▸</a><ul>'+km+'</ul></li><li><a href="country.html">Города и системы ▸</a><ul>'+cm+'</ul></li><li><a href="country.html">Страны и регионы</a></li><li><a href="changes.html">Изменения в базе данных</a></li></ul></li>'+
  '<li><a href="news.html">Дополнительно ▾</a><ul><li><a href="news.html">Новости и хронология</a></li><li><a href="gallery.html?misc=1">Разные фотогалереи</a></li><li><a href="news.html?site=1">Новости сайта</a></li><li><a href="admin.html">Редколлегия</a></li></ul></li>'+
  '<li><a href="update.html">Обновления ▾</a><ul><li><a href="update.html">Новые фотографии</a></li><li><a href="top.html">Топ за 24 часа</a></li></ul></li>'+
  '<li><a href="rules.html">Помощь ▾</a><ul><li><a href="rules.html">Правила сайта</a></li><li><a href="rules.html?p=pub">Критерии отбора фотографий</a></li><li><a href="rules.html?p=reasons">Замечания к фотографиям</a></li><li><a href="rules.html?p=index">Как рассчитывается индекс загрузки</a></li></ul></li>'+
  '<li><a href="search.html">Поиск ▾</a><ul><li><a href="search.html?t=photos">Поиск фотографий</a></li><li><a href="search.html?t=vehicles">Поиск ТС</a></li><li><a href="search.html?t=comments">Поиск комментариев</a></li><li><a href="search.html?t=authors">Поиск авторов</a></li></ul></li>'+
  '<li><a href="upload.html">Загрузить фото</a></li></ul>';
  const ftr=$("#ftr");
  if(ftr)ftr.innerHTML='<div class="footer"><a href="index.html">Главная</a> · <a href="rules.html">Правила</a> · <a href="admin.html">Редколлегия</a> · <a href="lk.html?tab=connect">Подключение</a> · <a href="#" id="darktoggle">Тёмная тема</a><br>© OpenTransportTable и авторы материалов, 2026. Использование фотографий и иных материалов, опубликованных на сайте, допускается только с разрешения их авторов.</div>';
  if(localStorage.getItem("ott_dark")==="1")document.body.classList.add("dark");
  const dt=$("#darktoggle");if(dt)dt.onclick=e=>{e.preventDefault();document.body.classList.toggle("dark");localStorage.setItem("ott_dark",document.body.classList.contains("dark")?"1":"0")};
  document.querySelectorAll(".menu>li>a").forEach(a=>a.addEventListener("click",e=>{if(innerWidth<860&&a.nextElementSibling){e.preventDefault();a.parentElement.classList.toggle("open")}}));
}
function renderUserbox(){
  const el=$("#userbox");if(!el)return;const u=me();
  el.innerHTML='<span class="ott_badge'+(MODE==="live"?" live":"")+'">'+(MODE==="live"?"● Supabase":"● Демо")+"</span>"+(u?
    '<a href="author.html?id='+u.id+'"><b>'+esc(u.username)+"</b></a>"+roleBadge(u.role)+' · <a href="lk.html">Личный кабинет</a> · <a href="upload.html">Загрузить фото</a>'+(canMod()?' · <a href="queue.html">Очередь</a>':"")+(isStaff()?' · <a href="citymod.html">Модерация городов</a>':"")+' · <a href="#" id="ott_logout">Выход</a>':
    '<a href="login.html">Войти</a> · <a href="register.html">Регистрация</a>');
  const lo=$("#ott_logout");if(lo)lo.onclick=e=>{e.preventDefault();SESSION=null;localStorage.removeItem("ott_session");if(SB)SB.auth.signOut();renderUserbox();location.href="index.html"};
}

/* ---------- общие рендеры ---------- */
function photoCap(p){const v=veh(p.vehicle),c=city(p.city);if(!v)return esc(c?c.name:"Фото");return "<b>"+esc(c?c.name:"")+"</b>, "+esc(model(v.model).name)+" № <b>"+esc(v.number)+"</b>"+(p.route?" — маршрут <b>"+esc(p.route)+"</b>":"")}
function thumb(p,extra){return '<div class="thumb"><a href="photo.html?id='+p.id+'"><img loading="lazy" decoding="async" src="'+p.url+'" alt=""></a><div class="cap">'+photoCap(p)+"</div>"+(p.place?"<div>"+esc(p.place)+"</div>":"")+"<div>"+esc(p.shot)+"</div><div>Автор: <a href=\"author.html?id="+p.author+'">'+esc(U(p.author).username)+'</a></div><div class="counters small">👁 '+p.views+" · 💬 "+p.comments.length+(p.rating?' · <span class="rate'+(p.rating<0?" neg":"")+'">'+(p.rating>0?"+":"")+p.rating+"</span>":"")+(extra||"")+"</div></div>"}
function pager(total,page,size,base){const n=Math.max(1,Math.ceil(total/size));if(n<=1)return"";let h='<div class="pager">';const L=p=>p===page?"<b>"+p+"</b>":'<a href="'+base+"&page="+p+'">'+p+"</a>";h+=L(1);if(page>3)h+=" … ";for(let p=Math.max(2,page-1);p<=Math.min(n-1,page+1);p++)h+=L(p);if(page<n-2)h+=" … ";if(n>1)h+=L(n);return h+"</div>"}

/* ---------- страницы ---------- */
const P={};
P.index=function(){
  const since=Date.now()-864e5;
  const recent=pub().sort((a,b)=>b.published-a.published).slice(0,18);
  const top=pub().filter(p=>p.published>since).sort((a,b)=>b.views-a.views).slice(0,8);
  const added={};pub().filter(p=>p.published>since).forEach(p=>{const c=city(p.city);const n=c?c.name:"?";added[n]=(added[n]||0)+1});
  const byC={};S.cities.filter(c=>c.status==="published").forEach(c=>{(byC[c.country]=byC[c.country]||[]).push(c)});
  const cn=S.news.filter(n=>n.kind==="city").sort((a,b)=>b.created-a.created).slice(0,8);
  const sn=S.news.filter(n=>n.kind==="site").sort((a,b)=>b.created-a.created).slice(0,4);
  return '<div class="ott_kpi"><div><b>'+pub().length+"</b>фотографий</div><div><b>"+S.vehicles.length+"</b>единиц ПС</div><div><b>"+S.cities.filter(c=>c.status==="published").length+"</b>городов</div><div><b>"+S.users.length+"</b>участников</div></div>"+
  '<div class="grid2"><div class="side"><h4>Самые популярные за 24 часа</h4>'+(top.map((p,i)=>'<div class="small" style="margin:5px 0">'+(i+1)+'. <a href="photo.html?id='+p.id+'">'+photoCap(p)+"</a> · 👁 "+p.views+"</div>").join("")||'<div class="muted">Пока пусто</div>')+
  '<h4>Поиск подвижного состава</h4><form class="box" action="list.html"><input name="q" placeholder="Бортовой номер"> <button class="btn">Найти</button></form>'+
  "<h4>Новости сайта</h4>"+sn.map(n=>'<div class="small" style="margin:6px 0"><b>'+fmtD(n.created)+"</b><br>"+esc(n.text)+"</div>").join("")+"</div>"+
  '<div class="col"><h4>Недавно добавленные фото</h4><div class="thumbs">'+(recent.map(p=>thumb(p)).join("")||'<div class="muted">Фотографий пока нет</div>')+"</div>"+
  "<h4>Новости ГЭТ</h4>"+(cn.map(n=>'<div style="margin:7px 0"><b><a href="city.html?id='+n.city+'">'+esc((city(n.city)||{}).name||"")+"</a></b>, <b>"+fmtD(n.created)+"</b><br>"+esc(n.text)+"</div>").join("")||'<div class="muted">Нет новостей</div>')+
  '<h4>Добавлено за последние 24 часа</h4><div class="small">'+(Object.keys(added).map(c=>"<b>"+esc(c)+"</b>: +"+added[c]).join(" · ")||"—")+"</div></div></div>"+
  '<h4>Регионы, города и системы</h4><div class="country-cols">'+(Object.keys(byC).map(c=>"<h4>"+esc(c)+"</h4>"+byC[c].map(x=>'<div><a href="city.html?id='+x.id+'">'+esc(x.name)+"</a></div>").join("")).join("")||'<div class="muted">Городов пока нет</div>')+"</div>";
};
P.country=function(){
  const code=Q("code"),kind=Q("t");
  const list=S.cities.filter(c=>c.status==="published"&&(!code||c.country===code)&&(!kind||c.kinds.indexOf(kind)>=0));
  const countries=[...new Set(S.cities.map(c=>c.country))].sort();
  const byR={};list.forEach(c=>{(byR[c.region||"—"]=byR[c.region||"—"]||[]).push(c)});
  const mine=SESSION?S.cities.filter(c=>c.by===SESSION):[];
  return "<h1>Список городов по регионам</h1>"+
  '<div class="box">Нет нужного города? <a href="#" onclick="OTT.cityForm();return false"><b>Создать свой город</b></a> — после модерации он будет опубликован для всех.</div>'+
  (kind?'<div class="crumbs">Вид транспорта: <b>'+kindName(kind)+"</b></div>":"")+
  (!code?'<h4>Выберите страну:</h4><div class="country-cols">'+countries.map(c=>'<div><a href="country.html?code='+encodeURIComponent(c)+(kind?"&t="+kind:"")+'">'+esc(c)+"</a></div>").join("")+"</div>":
  '<div class="crumbs"><a href="country.html">Страны</a> → '+esc(code)+"</div>"+
  (Object.keys(byR).map(r=>"<h4>"+esc(r)+"</h4>"+byR[r].map(c=>'<div style="margin:4px 0"><a href="city.html?id='+c.id+'"><b>'+esc(c.name)+'</b></a> <span class="small muted">'+c.kinds.map(kindName).join(", ")+" · добавил "+esc(U(c.by).username)+"</span></div>").join("")).join("")||'<div class="muted">В этой стране пока нет опубликованных городов.</div>'))+
  (mine.length?"<h4>Мои города</h4><table class=\"data\"><tr><th>Город</th><th>Статус</th></tr>"+mine.map(c=>"<tr><td>"+esc(c.name)+"</td><td>"+(c.status==="published"?"Опубликован":c.status==="pending"?"На модерации":"Отклонён"+(c.reason?": "+esc(c.reason):""))+"</td></tr>").join("")+"</table>":"");
};
P.city=function(){
  const c=city(Q("id"));if(!c)return '<div class="flash err">Город не найден. <a href="country.html">К списку городов</a></div>';
  const ds=S.depots.filter(d=>d.city===c.id);
  const news=S.news.filter(n=>n.kind==="city"&&n.city===c.id).sort((a,b)=>b.created-a.created);
  const gals=S.galleries.filter(g=>g.city===c.id);
  const photos=pub().filter(p=>p.city===c.id).sort((a,b)=>b.published-a.published).slice(0,12);
  const cnt={};pub().filter(p=>p.city===c.id).forEach(p=>cnt[p.author]=(cnt[p.author]||0)+1);
  const top=Object.keys(cnt).map(k=>[k,cnt[k]]).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const titles={tram:"Трамвайные предприятия",troll:"Троллейбусные предприятия",metro:"Предприятия метрополитена",ebus:"Предприятия электробусов"};
  return '<div class="crumbs"><a href="country.html?code='+encodeURIComponent(c.country)+'">'+esc(c.country)+"</a> → "+esc(c.name)+"</div><h1>"+esc(c.name)+"</h1>"+
  (c.status!=="published"?'<div class="flash err">Статус города: '+(c.status==="pending"?"ожидает модерации":"отклонён")+(c.reason?" ("+esc(c.reason)+")":"")+". "+(isStaff()?'<a href="citymod.html">Перейти к модерации</a>':"")+"</div>":"")+
  (c.desc?'<div class="box">'+esc(c.desc)+"</div>":"")+
  '<div class="grid2"><div class="col"><h4>Хронология</h4>'+(news.map(n=>'<div style="margin:6px 0"><b>'+fmtD(n.created)+"</b> — "+esc(n.text)+"</div>").join("")||'<div class="muted">Записей нет</div>')+
  c.kinds.map(k=>"<h4>"+(titles[k]||kindName(k)+" — предприятия")+"</h4>"+
    '<div class="small" style="margin-bottom:5px"><a href="list.html?city='+c.id+"&t="+k+'">Список подвижного состава</a> · <a href="models.html?t='+k+'">Список моделей</a></div>'+
    (ds.filter(d=>d.kind===k).map(d=>'<div class="depot"><span class="mark">'+(d.closed?"×":"•")+"</span> <b>"+esc(d.name)+"</b>"+(d.desc?'<div class="small">'+esc(d.desc)+"</div>":"")+(d.addr?'<div class="small">Адрес: <b>'+esc(d.addr)+"</b></div>":"")+(d.routes?'<div class="small">Обслуживаемые маршруты: '+esc(d.routes)+"</div>":"")+'<div class="small"><a href="list.html?city='+c.id+"&depot="+d.id+'">Составы</a>'+(isStaff()?' · <a href="#" onclick="OTT.depotForm('+d.id+');return false">править</a>':"")+"</div></div>").join("")||'<div class="muted small">Предприятия не добавлены</div>')+
    (isStaff()?'<div class="small" style="margin:5px 0"><a href="#" onclick="OTT.depotForm(0,'+c.id+",'"+k+"');return false\">+ добавить предприятие</a></div>":"")).join("")+
  "<h4>Фотогалереи</h4>"+(gals.map(g=>'<div><a href="gallery.html?id='+g.id+'">'+esc(g.title)+"</a></div>").join("")||'<div class="muted small">Галерей нет</div>')+
  '<h4>Последние фотографии</h4><div class="thumbs">'+(photos.map(p=>thumb(p)).join("")||'<div class="muted">Нет фото</div>')+"</div></div>"+
  '<div class="side"><h4>Быстрый поиск ТС</h4><form class="box" action="list.html"><input type="hidden" name="city" value="'+c.id+'"><input name="q" placeholder="Бортовой номер"> <button class="btn">Найти</button></form>'+
  "<h4>Активные фотографы города</h4>"+(top.map((t,i)=>'<div>'+(i+1)+'-е место: <b><a href="author.html?id='+t[0]+'">'+esc(U(t[0]).username)+"</a></b> — "+t[1]+" фото</div>").join("")||'<div class="muted">Нет данных</div>')+
  '<div class="small muted" style="margin-top:9px">Город добавил: '+esc(U(c.by).username)+(c.published?"<br>Опубликован "+fmtD(c.published):"")+"</div></div></div>";
};
P.list=function(){
  const cq=Q("city"),dq=Q("depot"),mq=Q("model"),t=Q("t"),purpose=Q("purpose")||"any",sort=Q("sort")||"number",show=Q("show")||"split",qq=Q("q").toLowerCase(),page=+Q("page")||1,size=100;
  let rows=S.vehicles.filter(v=>(!cq||v.city===+cq)&&(!dq||v.depot===+dq)&&(!mq||v.model===+mq)&&(!t||model(v.model).kind===t)&&(purpose==="any"||v.purpose===purpose)&&(!qq||v.number.toLowerCase().indexOf(qq)>=0));
  const inactive=["scrapped","transferred","renumbered","modernized","plate","unknown"];
  const cmp={number:(a,b)=>a.number.localeCompare(b.number,undefined,{numeric:true}),built:(a,b)=>(a.built||"").localeCompare(b.built||""),since:(a,b)=>(a.since||"").localeCompare(b.since||""),withdrawn:(a,b)=>(a.withdrawn||"").localeCompare(b.withdrawn||""),note:(a,b)=>(a.note||"").localeCompare(b.note||"")};
  rows.sort(cmp[sort]||cmp.number);
  const total=rows.length,slice=rows.slice((page-1)*size,page*size);
  const act=slice.filter(v=>inactive.indexOf(v.status)<0),dead=slice.filter(v=>inactive.indexOf(v.status)>=0);
  const c=cq?city(cq):null,m=mq?model(mq):null;
  const sub=[c?c.name:"",m?m.name:"",t?kindName(t).toLowerCase():""].filter(Boolean).join(", ");
  const base="list.html?city="+cq+"&depot="+dq+"&model="+mq+"&t="+t+"&purpose="+purpose+"&sort="+sort+"&show="+show+"&q="+encodeURIComponent(qq);
  const cols=["№","Модель","Зав.№","Постр.","С...","Нач.раб.","Отставл.","По...","Депо/Парк","Примечание"];
  const table=rs=>'<table class="data"><tr>'+(isStaff()?'<th><input type="checkbox" onclick="OTT.bulkAll(this)"></th>':"")+cols.map(x=>"<th>"+x+"</th>").join("")+(isStaff()?"<th></th>":"")+"</tr>"+
    rs.map(v=>'<tr class="st-'+v.status+'">'+(isStaff()?'<td><input type="checkbox" class="ott_bulk" value="'+v.id+'"></td>':"")+'<td><a href="vehicle.html?id='+v.id+'"><b>'+esc(v.number)+'</b></a></td><td><a href="model.html?id='+v.model+'">'+esc(model(v.model).name)+"</a></td><td>"+esc(v.serial)+"</td><td>"+esc(v.built)+"</td><td>"+esc(v.since)+"</td><td>"+esc(v.start)+"</td><td>"+esc(v.withdrawn)+"</td><td>"+esc(v.scrapped)+"</td><td>"+esc((depot(v.depot)||{}).name||"")+'</td><td class="small">'+esc(v.note)+"</td>"+(isStaff()?'<td class="small"><a href="#" onclick="OTT.vehForm('+v.id+');return false">✎</a> <a href="#" onclick="OTT.vehDel('+v.id+');return false" style="color:#c00">✕</a></td>':"")+"</tr>").join("")+"</table>";
  const views=JSON.parse(localStorage.getItem("ott_views")||"[]");
  return "<h1>Список подвижного состава</h1>"+(sub?"<h2>"+esc(sub)+"</h2>":"")+
  '<div class="ott_toolbar"><form action="list.html" style="display:inline"><input type="hidden" name="city" value="'+cq+'"><input type="hidden" name="t" value="'+t+'"><input name="q" placeholder="Поиск по номеру" value="'+esc(qq)+'"> <button class="btn">Найти</button></form>'+
  '<select onchange="location.href=\''+base+'&purpose=\'+this.value">'+["any","passenger","service","museum"].map(p=>'<option value="'+p+'"'+(purpose===p?" selected":"")+">"+{any:"любое назначение",passenger:"пассажирские",service:"служебные",museum:"музейные"}[p]+"</option>").join("")+"</select>"+
  '<select onchange="location.href=\''+base+'&sort=\'+this.value">'+Object.keys({number:"по бортовому номеру",built:"по дате постройки",since:"по дате поступления",withdrawn:"по дате выбытия",note:"по примечанию"}).map(k=>'<option value="'+k+'"'+(sort===k?" selected":"")+">"+{number:"по бортовому номеру",built:"по дате постройки",since:"по дате поступления",withdrawn:"по дате выбытия",note:"по примечанию"}[k]+"</option>").join("")+"</select>"+
  '<select onchange="location.href=\''+base+'&show=\'+this.value">'+["split","all","active"].map(k=>'<option value="'+k+'"'+(show===k?" selected":"")+">"+{split:"списанные отдельно",all:"всё в одной таблице",active:"только действующие"}[k]+"</option>").join("")+"</select>"+
  '<button class="btn" onclick="OTT.saveView(\''+base+'\')">💾 Сохранить вид</button>'+
  (isStaff()?'<button class="btn primary" onclick="OTT.vehForm(0,'+(cq||0)+')">+ ТС</button><button class="btn" onclick="OTT.bulkDel()">Удалить выбранные</button>':"")+"</div>"+
  (views.length?'<div class="small muted">Сохранённые виды: '+views.map((v,i)=>'<a href="'+v.url+'">'+esc(v.name)+'</a> <a href="#" onclick="OTT.delView('+i+');return false" style="color:#c00">✕</a>').join(" · ")+"</div>":"")+
  pager(total,page,size,base)+
  (show==="split"?table(act)+(dead.length?"<h4>Списанные, переданные и модернизированные ТС</h4>"+table(dead):""):show==="active"?table(act):table(slice))+
  '<div class="small muted">Показано записей: '+slice.length+" из "+total+"</div>"+pager(total,page,size,base)+
  '<h4>Цветовые обозначения</h4><div class="legend">'+Object.keys(VSTATUS).map(k=>'<span class="st-'+k+'">'+VSTATUS[k]+"</span>").join("")+"</div>"+
  (!isStaff()?'<div class="box"><a href="lk.html?tab=subs">Предложить дополнения к базе</a></div>':"");
};
P.vehicle=function(){
  const v=veh(Q("id"));if(!v)return '<div class="flash err">ТС не найдено</div>';
  const c=city(v.city),m=model(v.model),d=depot(v.depot);
  const all=pub().filter(p=>p.vehicle===v.id);
  const mains=all.filter(p=>p.bind==="main"),sec=all.filter(p=>p.bind!=="main");
  const byY={};mains.forEach(p=>{(byY[p.y]=byY[p.y]||[]).push(p)});
  return "<h1>"+esc(c?c.name:"")+", "+esc(m.name)+" № "+esc(v.number)+"</h1>"+
  '<table class="data" style="max-width:660px"><tr><td>Город:</td><td><b><a href="city.html?id='+v.city+'">'+esc(c?c.name:"")+"</a></b></td></tr>"+
  "<tr><td>Депо/Парк:</td><td><b>"+esc(d?d.name:"")+"</b></td></tr>"+
  '<tr><td>Модель:</td><td><b><a href="model.html?id='+m.id+'">'+esc(m.name)+"</a></b></td></tr>"+
  "<tr><td>Построен:</td><td><b>"+esc(v.built)+"</b></td></tr><tr><td>Заводской №:</td><td><b>"+esc(v.serial)+"</b></td></tr>"+
  '<tr><td>Текущее состояние:</td><td><span class="st-'+v.status+'" style="padding:1px 7px">'+VSTATUS[v.status]+"</span></td></tr>"+
  "<tr><td>Назначение:</td><td>"+{passenger:"Пассажирский",service:"Служебный",museum:"Музейный"}[v.purpose]+"</td></tr>"+
  (v.note?'<tr><td>Примечание:</td><td class="small">'+esc(v.note)+"</td></tr>":"")+"</table>"+
  (sec.length?'<div class="small">Второстепенные и условные фото ('+sec.length+'): <a href="#" onclick="document.getElementById(\'ott_sec\').style.display=\'flex\';return false">показывать</a></div><div class="thumbs" id="ott_sec" style="display:none">'+sec.map(p=>thumb(p)).join("")+"</div>":"")+
  "<h4>Фотографии</h4>"+(Object.keys(byY).sort((a,b)=>b-a).map(y=>"<h4>"+y+'</h4><div class="thumbs">'+byY[y].map(p=>thumb(p)).join("")+"</div>").join("")||'<div class="muted">Фотографий нет</div>')+
  '<h4>Списки подвижного состава</h4><div class="small"><a href="list.html?city='+v.city+"&depot="+(v.depot||"")+"&model="+m.id+'">'+esc(c?c.name:"")+" → "+esc(d?d.name:"")+" → "+esc(m.name)+'</a><br><a href="list.html?city='+v.city+"&model="+m.id+'">'+esc(c?c.name:"")+" → "+esc(m.name)+'</a><br><a href="list.html?model='+m.id+'">'+esc(m.name)+" (все города)</a></div>";
};
P.models=function(){
  const t=Q("t")||"tram",ms=S.models.filter(m=>m.kind===t);
  return "<h1>Модели — "+kindName(t)+'</h1><div class="filters">'+KINDS.map(k=>k[0]===t?"<b>"+k[1]+"</b>":'<a href="models.html?t='+k[0]+'">'+k[1]+"</a>").join(" · ")+"</div>"+
  '<table class="data" style="max-width:720px"><tr><th>Модель</th><th>Производитель</th><th>Кол-во ТС</th></tr>'+
  (ms.map(m=>'<tr><td><a href="model.html?id='+m.id+'">'+esc(m.name)+"</a></td><td>"+esc(m.man)+"</td><td>"+S.vehicles.filter(v=>v.model===m.id).length+"</td></tr>").join("")||'<tr><td colspan="3" class="muted">Моделей нет</td></tr>')+"</table>"+
  (isStaff()?'<div class="box"><a href="#" onclick="OTT.addModel(\''+t+'\');return false">+ Добавить модель</a></div>':"");
};
P.model=function(){
  const m=S.models.find(x=>x.id===+Q("id"));if(!m)return '<div class="flash err">Модель не найдена</div>';
  const vs=S.vehicles.filter(v=>v.model===m.id),g={passenger:{},service:{},museum:{}};
  vs.forEach(v=>{const cc=city(v.city);if(!cc)return;const gr=g[v.purpose]||g.passenger;(gr[cc.country]=gr[cc.country]||{})[cc.name]=gr[cc.country][cc.name]||{total:0,active:0,id:cc.id};gr[cc.country][cc.name].total++;if(v.status==="operating")gr[cc.country][cc.name].active++});
  const sect=(title,gr)=>{const cs=Object.keys(gr);if(!cs.length)return"";let tot=0,act=0;
    const rows=cs.sort().map(cn=>{let ct=0,ca=0;const cities=Object.keys(gr[cn]).map(nm=>{const v=gr[cn][nm];ct+=v.total;ca+=v.active;return '<tr><td style="padding-left:24px"><a href="list.html?city='+v.id+"&model="+m.id+'">'+esc(nm)+"</a></td><td>"+v.total+" / "+v.active+"</td></tr>"}).join("");tot+=ct;act+=ca;return "<tr><th>"+esc(cn)+"</th><th>"+ct+" / "+ca+"</th></tr>"+cities}).join("");
    return "<h4>"+title+'</h4><table class="data" style="max-width:440px"><tr><th>Город</th><th>Кол-во</th></tr>'+rows+"<tr><th>Всего</th><th>"+tot+" / "+act+"</th></tr></table>"};
  return "<h1>"+esc(m.name)+'</h1><div class="muted">'+esc(m.man)+'</div><div class="small" style="margin:6px 0"><a href="models.html?t='+m.kind+'">К списку моделей</a> · <a href="list.html?model='+m.id+'">Список подвижного состава</a></div>'+
  '<h2>Эксплуатация в городах</h2><div class="small muted">Через косую черту указано количество всего ПС / только действующего ПС.</div>'+
  sect("Как линейный ПС",g.passenger)+sect("Как служебный ПС",g.service)+sect("Как музейный ПС",g.museum);
};
P.photo=function(){
  const p=photo(Q("id"));if(!p)return '<div class="flash err">Фото не найдено</div>';
  const v=veh(p.vehicle),c=city(p.city),m=v?model(v.model):null,d=v?depot(v.depot):null,u=me();
  const visible=p.status==="published"||p.status==="conditional";
  if(visible&&!sessionStorage.getItem("ott_view_"+p.id)){p.views++;sessionStorage.setItem("ott_view_"+p.id,"1");save()}
  const reasons=(p.reasons||[]).map(r=>REMARKS[r]||r);
  const cp=pub().filter(x=>x.city===p.city).sort((a,b)=>a.published-b.published),i=cp.findIndex(x=>x.id===p.id);
  const prev=cp[i-1],next=cp[i+1];
  const myRate=u?(S.ratings[p.id+"_"+u.id]||0):0;
  const voters=Object.keys(S.ratings).filter(k=>k.indexOf(p.id+"_")===0).map(k=>({u:U(k.split("_")[1]),val:S.ratings[k]}));
  return (!visible?'<div class="flash err">'+statusBadge(p.status)+" "+(reasons.length?"<br>Замечания: <b>"+reasons.map(esc).join("; ")+"</b>":"")+" "+(canMod()&&p.status==="queue"?'· <a href="review.html?id='+p.id+'">Рассмотреть</a>':"")+"</div>":"")+
  (u&&p.author===u.id&&p.status==="held"?'<div class="box">Фото задержано для исправления. <a href="upload.html?fix='+p.id+'">Исправить и вернуть в очередь</a> · <a href="#" onclick="OTT.refuse('+p.id+');return false">Отказаться от исправления (−1 к индексу)</a></div>':"")+
  (u&&p.author===u.id&&p.status==="rejected"?'<div class="box"><a href="#" onclick="OTT.review('+p.id+');return false">Подать заявку на пересмотр</a></div>':"")+
  '<div class="photo-main"><span class="photo-nav"'+(prev?' onclick="location.href=\'photo.html?id='+prev.id+'\'"':' style="opacity:.25"')+'>‹</span><img src="'+p.url+'" alt=""><span class="photo-nav"'+(next?' onclick="location.href=\'photo.html?id='+next.id+'\'"':' style="opacity:.25"')+">›</span></div>"+
  '<div class="caption">'+photoCap(p)+"</div><div><b>"+esc(p.place)+"</b></div>"+
  '<div>Автор: <b><a href="author.html?id='+p.author+'">'+esc(U(p.author).username)+"</a></b>"+roleBadge(U(p.author).role)+" · Дата: <b>"+esc(p.shot)+"</b></div>"+
  (p.note?'<div class="small">'+esc(p.note)+"</div>":"")+
  '<div class="grid2"><div class="col"><h4>Статистика</h4><div>Лицензия: <b>'+esc(p.license)+"</b>"+(p.notAuthor?" · Источник: "+esc(p.source):"")+"</div><div>Опубликовано <b>"+fmtDT(p.published)+"</b></div><div>Просмотров — <b>"+p.views+"</b></div>"+
  '<h4>Оценка</h4><div>Рейтинг: <b class="rate'+(p.rating<0?" neg":"")+'">'+(p.rating>0?"+":"")+p.rating+"</b>"+
  (u&&p.author!==u.id&&visible?' <button class="btn'+(myRate===1?" primary":"")+'" onclick="OTT.rate('+p.id+',1)">+1</button> <button class="btn'+(myRate===-1?" primary":"")+'" onclick="OTT.rate('+p.id+',-1)">−1</button>':"")+"</div>"+
  '<div class="small">'+voters.map(x=>esc(x.u.username)+" "+(x.val>0?"+1":"−1")).join(" · ")+"</div></div>"+
  '<div class="col">'+(v?"<h4><a href=\"vehicle.html?id="+v.id+'">'+esc(c?c.name:"")+", "+esc(m.name)+" № "+esc(v.number)+'</a></h4><table class="data" style="max-width:560px"><tr><td>Депо/Парк:</td><td><b>'+esc(d?d.name:"")+'</b></td></tr><tr><td>Модель:</td><td><b><a href="model.html?id='+m.id+'">'+esc(m.name)+'</a></b></td></tr><tr><td>Построен:</td><td><b>'+esc(v.built)+'</b></td></tr><tr><td>Заводской №:</td><td><b>'+esc(v.serial)+"</b></td></tr><tr><td>Текущее состояние:</td><td>"+VSTATUS[v.status]+"</td></tr><tr><td>Назначение:</td><td>"+{passenger:"Пассажирский",service:"Служебный",museum:"Музейный"}[v.purpose]+"</td></tr></table>":"")+
  '<h4>Параметры съёмки</h4><table class="data" style="max-width:460px">'+Object.keys(p.exif||{}).map(k=>"<tr><td>"+esc(k)+":</td><td>"+esc(p.exif[k])+"</td></tr>").join("")+"</table></div></div>"+
  (canMod()&&p.votes.length?"<h4>Голоса модераторов</h4><table class=\"data\" style=\"max-width:600px\"><tr><th>Модератор</th><th>И</th><th>К</th><th>Особое</th></tr>"+p.votes.map(x=>"<tr><td>"+esc(U(x.mod).username)+"</td><td>"+(x.info>0?"+":x.info<0?"−":"0")+"</td><td>"+(x.quality>0?"+":x.quality<0?"−":"0")+"</td><td>"+(x.reject?"не подлежит":x.hold?"задержать":"")+"</td></tr>").join("")+"</table>":"")+
  "<h4>Комментарии · "+p.comments.length+"</h4>"+
  p.comments.map(cm=>'<div class="comment"><div class="head">'+fmtDT(cm.created)+'</div><b><a href="author.html?id='+cm.author+'">'+esc(U(cm.author).username)+"</a></b>"+roleBadge(U(cm.author).role)+
    (cm.parent?'<div class="quote">&gt; '+esc((p.comments.find(x=>x.id===cm.parent)||{}).text||"")+"</div>":"")+"<div>"+esc(cm.text)+'</div><div class="small"><span class="rate'+(cm.rating<0?" neg":"")+'">'+(cm.rating>0?"+":"")+cm.rating+"</span>"+
    (u?' · <a href="#" onclick="OTT.crate('+p.id+","+cm.id+',1);return false">+</a> / <a href="#" onclick="OTT.crate('+p.id+","+cm.id+',-1);return false">−</a> · <a href="#" onclick="OTT.reply('+cm.id+');return false">Ответить</a>':"")+"</div></div>").join("")+
  (u?'<h4>Ваш комментарий</h4><div id="ott_reply" class="small"></div><textarea id="ott_ctext" rows="4" cols="70"></textarea><br><button class="btn primary" onclick="OTT.comment('+p.id+')">Отправить</button>':'<div class="box">Вы не вошли на сайт. Комментарии могут оставлять только зарегистрированные пользователи.</div>');
};
P.gallery=function(){
  const id=Q("id"),g=id?S.galleries.find(x=>x.id===+id):null;
  const photos=g?pub().filter(p=>p.gallery===g.id):pub().filter(p=>p.gallery);
  const title=g?g.title:"Разные фотогалереи";
  return '<div class="crumbs">'+(g?'<a href="city.html?id='+g.city+'">'+esc((city(g.city)||{}).name||"")+" → </a>":"")+esc(title)+"</div><h1>"+esc(title)+"</h1>"+
  (g&&g.desc?'<div class="box">'+esc(g.desc)+"</div>":"")+
  (!g?S.galleries.map(x=>'<div class="box"><a href="gallery.html?id='+x.id+'"><b>'+esc(x.title)+"</b></a> — "+esc((city(x.city)||{}).name||"")+'<div class="small muted">'+esc(x.desc)+"</div></div>").join(""):"")+
  '<div class="thumbs">'+(photos.map(p=>thumb(p)).join("")||'<div class="muted">В галерее пока нет фотографий.</div>')+"</div>"+
  '<div class="small muted" style="margin-top:8px">Показано изображений: '+photos.length+". Фотографии отсортированы по дате съёмки, вверху самые новые.</div>";
};
P.update=function(){
  const page=+Q("page")||1,time=+Q("time")||72,cq=Q("city"),since=Date.now()-time*36e5;
  let rows=pub().filter(p=>p.published>since&&(!cq||p.city===+cq)).sort((a,b)=>b.published-a.published);
  const total=rows.length;rows=rows.slice((page-1)*CFG.PAGE,page*CFG.PAGE);
  const base="update.html?time="+time+"&city="+cq;
  const cs=[...new Set(pub().map(p=>p.city))];
  return "<h1>Новые фотографии за "+time+" ч.</h1><div class=\"filters\">"+[24,72,168].map(t=>t===time?"<b>"+t+" ч</b>":'<a href="update.html?time='+t+'">'+t+" ч</a>").join(" · ")+"</div>"+
  '<div class="filters">Города: <select onchange="location.href=\''+base+'&city=\'+this.value"><option value="">(все)</option>'+cs.map(c=>'<option value="'+c+'"'+(+cq===c?" selected":"")+">"+esc((city(c)||{}).name||"")+"</option>").join("")+"</select></div>"+
  pager(total,page,CFG.PAGE,base)+'<table class="data">'+(rows.map(p=>'<tr><td style="white-space:nowrap">'+fmtDT(p.published)+'</td><td style="width:216px">'+thumb(p)+"</td><td>"+esc(p.note)+"</td></tr>").join("")||'<tr><td class="muted">Нет фото за период</td></tr>')+"</table>"+
  '<div class="small muted">Всего добавлено за выбранный период: '+total+"</div>"+pager(total,page,CFG.PAGE,base);
};
P.top=function(){
  const mode=Q("mode")||"views",since=Date.now()-864e5;
  let rows=pub().filter(p=>p.published>since);
  rows=mode==="commented"?rows.sort((a,b)=>b.comments.length-a.comments.length):rows.sort((a,b)=>mode==="reverse"?a.views-b.views:b.views-a.views);
  rows=rows.slice(0,30);
  const T={views:"30 самых просматриваемых фото за 24 часа",reverse:"30 самых непросматриваемых фото за 24 часа",commented:"Наиболее обсуждаемые в течение последних суток"};
  return "<h1>"+T[mode]+'</h1><div class="filters">'+Object.keys(T).map(k=>k===mode?"<b>"+T[k]+"</b>":'<a href="top.html?mode='+k+'">'+T[k]+"</a>").join(" · ")+'</div><div class="thumbs">'+(rows.map(p=>thumb(p)).join("")||'<div class="muted">Нет данных за сутки</div>')+"</div>";
};
P.upload=function(){
  const u=me();if(!u)return '<div class="flash err">К данному разделу имеют доступ только зарегистрированные пользователи. <a href="login.html">Войти</a></div>';
  const fix=+Q("fix")||0,cities=S.cities.filter(c=>c.status==="published");
  const today=S.photos.filter(p=>p.author===u.id&&new Date(p.created).toDateString()===new Date().toDateString()).length;
  return "<h1>"+(fix?"Исправление фото #"+fix:"Загрузка фотографии")+"</h1>"+
  '<div class="box small">Индекс загрузки: <b>'+u.idx+"</b> · лимит на сегодня: <b>"+(u.idx<=10?Math.floor(u.idx):"∞")+"</b> (загружено "+today+") · JPEG/WEBP, рекомендуемая ширина от 1024 px. Фото сжимается браузером автоматически."+(u.idx>=55?" При индексе ≥55 — прямая публикация.":"")+"</div>"+
  '<div class="formrow"><label>Файл '+(fix?"(необязательно)":"*")+'</label><input type="file" id="ott_file" accept="image/jpeg,image/webp,image/png"></div><div id="ott_prev"></div>'+
  '<div class="formrow"><label>Город *</label><select id="ott_city" onchange="OTT.fillVeh()">'+cities.map(c=>'<option value="'+c.id+'">'+esc(c.name)+"</option>").join("")+"</select></div>"+
  '<div class="formrow"><label>Бортовой номер (привязка к БД)</label><select id="ott_veh"></select> <select id="ott_bind"><option value="main">основная</option><option value="secondary">второстепенная</option><option value="conditional">условная</option></select></div>'+
  '<div class="formrow"><label>Или галерея (инфраструктура, события)</label><select id="ott_gal"><option value="">— нет —</option>'+S.galleries.map(g=>'<option value="'+g.id+'">'+esc(g.title)+"</option>").join("")+"</select></div>"+
  '<div class="formrow"><label>Маршрут</label><input id="ott_route" size="12"></div>'+
  '<div class="formrow"><label>Место съёмки</label><input id="ott_place" size="56"></div>'+
  '<div class="formrow"><label>Дата съёмки *</label><input id="ott_day" size="4" placeholder="ДД"> <select id="ott_month"><option value="">ММ</option>'+MONTHS.map((m,i)=>'<option value="'+(i+1)+'">'+m+"</option>").join("")+'</select> <input id="ott_year" size="6" placeholder="ГГГГ" value="2026"></div>'+
  '<div class="formrow"><label>Ракурс</label><div id="ott_angles">'+["↖","↑","↗","←","→","↙","↓","↘"].map(a=>'<span class="angle" data-a="'+a+'" onclick="OTT.angle(this)">'+a+"</span>").join("")+"</div></div>"+
  '<div class="formrow"><label>Примечание</label><textarea id="ott_note" rows="3" cols="56"></textarea></div>'+
  '<div class="formrow"><label><input type="checkbox" id="ott_na"> Я не автор этого фото</label> <input id="ott_src" size="36" placeholder="Автор / источник"></div>'+
  '<div class="formrow"><label>Лицензия</label><select id="ott_lic"><option>Copyright ©</option><option>CC BY</option><option>CC BY-SA</option><option>CC0</option></select></div>'+
  '<button class="btn primary" onclick="OTT.send('+fix+')">'+(fix?"Вернуть в очередь":"Отправить")+"</button>";
};
P.queue=function(){
  if(!canMod())return '<div class="flash err">Раздел доступен только фотомодераторам.</div>';
  const rows=S.photos.filter(p=>p.status==="queue").sort((a,b)=>a.created-b.created);
  return "<h1>Очередь модерации · "+rows.length+'</h1><div class="thumbs">'+(rows.map(p=>thumb(p,"<div>"+fmtDT(p.created)+' · <a href="review.html?id='+p.id+'"><b>Рассмотреть</b></a></div>')).join("")||'<div class="muted">Очередь пуста</div>')+"</div>";
};
P.review=function(){
  if(!canMod())return '<div class="flash err">Только фотомодераторы рассматривают фото.</div>';
  const p=photo(Q("id"));if(!p)return '<div class="flash err">Фото не найдено</div>';
  if(p.status!=="queue")return '<div class="flash">Фото уже рассмотрено ('+PSTATUS[p.status]+'). <a href="queue.html">К очереди</a></div>';
  if(me()&&p.author===me().id)return '<div class="flash err">Нельзя голосовать по своему фото. <a href="queue.html">К очереди</a></div>';
  return "<h1>Рассмотрение фото #"+p.id+'</h1><div class="photo-main"><img src="'+p.url+'"></div><div class="caption">'+photoCap(p)+"</div>"+
  "<div>"+esc(p.place)+" · "+esc(p.shot)+" · ракурс "+esc(p.angle)+" · "+esc(p.note)+"</div>"+
  '<div class="small">Автор: '+esc(U(p.author).username)+(p.notAuthor?" · не автор, источник: "+esc(p.source):"")+" · загружено "+fmtDT(p.created)+"</div>"+
  "<h4>Голоса ("+p.votes.length+"/3)</h4><div class=\"small\">"+(p.votes.map(v=>esc(U(v.mod).username)+": И"+(v.info>0?"+":v.info<0?"−":"0")+" К"+(v.quality>0?"+":v.quality<0?"−":"0")+(v.reject?" · не подлежит":"")+(v.hold?" · задержать":"")).join(" · ")||"нет")+"</div>"+
  '<div class="votebox"><div class="formrow"><label>Информационная ценность (И)</label><select id="ott_i"><option value="1">+ повышенная</option><option value="0" selected>средне</option><option value="-1">− пониженная</option></select></div>'+
  '<div class="formrow"><label>Качество и красота (К)</label><select id="ott_q"><option value="1">+ повышенная</option><option value="0" selected>средне</option><option value="-1">− пониженная</option></select></div>'+
  '<div class="formrow"><label><input type="checkbox" id="ott_rej"> Фото не подлежит публикации</label> <label><input type="checkbox" id="ott_hold"> Задержать для исправления</label></div>'+
  '<div class="formrow"><label>Замечания (обязательны при оценке «−»)</label><div class="remarks-list">'+REMARKS.map((r,i)=>'<label><input type="checkbox" class="ott_rem" value="'+i+'"> '+esc(r)+"</label>").join("")+"</div></div>"+
  '<div class="formrow"><label>Комментарий модератора</label><input id="ott_vc" size="64"></div>'+
  '<button class="btn primary" onclick="OTT.vote('+p.id+')">Проголосовать</button> <a href="queue.html" style="margin-left:10px">Следующее фото</a></div>';
};
P.lk=function(){
  const u=me();if(!u)return '<div class="flash err">Требуется вход. <a href="login.html">Войти</a></div>';
  const tab=Q("tab")||"info";
  const tabs={info:"Информация",journal:"Журнал и мои фото",cities:"Мои города",subs:"Предложения ТС",connect:"Подключение"};
  if(isStaff())tabs.admin="База (админ)";
  let body="";
  if(tab==="info"){
    const my=S.photos.filter(p=>p.author===u.id);
    body='<table class="data" style="max-width:540px"><tr><td>Имя:</td><td><b>'+esc(u.username)+"</b>"+roleBadge(u.role)+"</td></tr>"+
    "<tr><td>Роль:</td><td>"+{owner:"Владелец",admin:"Администратор",photomod:"Фотомодератор",user:"Пользователь"}[u.role]+"</td></tr>"+
    "<tr><td>Дата регистрации:</td><td>"+fmtD(u.created)+"</td></tr>"+
    "<tr><td>Индекс загрузки:</td><td><b>"+u.idx+"</b> "+(u.idx<=10?"(лимит в день: "+Math.floor(u.idx)+")":"(без дневного лимита)")+(u.idx>=55?" · прямая публикация":"")+"</td></tr>"+
    "<tr><td>Фотографий:</td><td>"+my.length+" (опубликовано "+my.filter(p=>p.status==="published"||p.status==="conditional").length+")</td></tr>"+
    "<tr><td>О себе:</td><td>"+esc(u.about||"")+'</td></tr></table><div class="box"><a href="upload.html"><b>Загрузить фото</b></a></div>';
  }
  if(tab==="journal"){
    const my=S.photos.filter(p=>p.author===u.id).sort((a,b)=>b.created-a.created);
    const j=S.journal.filter(x=>x.user===u.id);
    body='<h4>Мои фотографии</h4><table class="data"><tr><th>Фото</th><th>Статус</th><th>Замечания</th><th>Действия</th></tr>'+
    my.map(p=>'<tr><td><a href="photo.html?id='+p.id+'">#'+p.id+"</a> "+photoCap(p)+"</td><td>"+statusBadge(p.status)+'</td><td class="small">'+(p.reasons||[]).map(r=>esc(REMARKS[r]||r)).join("; ")+'</td><td class="small">'+(p.status==="held"?'<a href="upload.html?fix='+p.id+'">Исправить</a>':"")+(p.status==="rejected"?'<a href="#" onclick="OTT.review('+p.id+');return false">Пересмотр</a>':"")+"</td></tr>").join("")+"</table>"+
    '<h4>Журнал</h4><table class="data" style="max-width:660px"><tr><th>Дата</th><th>Фото</th><th>Событие</th><th>Индекс</th></tr>'+
    (j.map(x=>"<tr><td>"+fmtDT(x.created)+"</td><td>"+(x.photo?'<a href="photo.html?id='+x.photo+'">#'+x.photo+"</a>":"")+"</td><td>"+esc(x.event)+"</td><td>"+(x.delta>0?"+":"")+(x.delta||"")+"</td></tr>").join("")||'<tr><td colspan="4" class="muted">Пусто</td></tr>')+"</table>";
  }
  if(tab==="cities"){
    const mine=S.cities.filter(c=>c.by===u.id);
    body='<div class="box"><a href="#" onclick="OTT.cityForm();return false">Создать город</a></div><table class="data"><tr><th>Город</th><th>Страна</th><th>Статус</th><th>Причина</th></tr>'+
    (mine.map(c=>"<tr><td>"+(c.status==="published"?'<a href="city.html?id='+c.id+'">'+esc(c.name)+"</a>":esc(c.name))+"</td><td>"+esc(c.country)+"</td><td>"+{pending:"На модерации",published:"Опубликован",rejected:"Отклонён"}[c.status]+'</td><td class="small">'+esc(c.reason||"")+"</td></tr>").join("")||'<tr><td colspan="4" class="muted">Вы ещё не создавали городов</td></tr>')+"</table>";
  }
  if(tab==="subs"){
    const mine=S.subs.filter(s=>s.user===u.id);
    body='<h4>Предложить ТС в базу</h4><div class="box"><div class="formrow"><label>Город</label><select id="ott_sc">'+S.cities.filter(c=>c.status==="published").map(c=>'<option value="'+c.id+'">'+esc(c.name)+"</option>").join("")+"</select></div>"+
    '<div class="formrow"><label>Модель</label><select id="ott_sm">'+S.models.map(m=>'<option value="'+m.id+'">'+esc(m.name)+"</option>").join("")+"</select></div>"+
    '<div class="formrow"><label>Бортовой №</label><input id="ott_sn" size="12"></div>'+
    '<div class="formrow"><label>Зав.№ / год постройки</label><input id="ott_ss" size="9"> <input id="ott_sb" size="9"></div>'+
    '<div class="formrow"><label>Примечание</label><input id="ott_snote" size="50"></div>'+
    '<button class="btn primary" onclick="OTT.sub()">Отправить заявку</button></div>'+
    '<h4>Мои заявки</h4><table class="data"><tr><th>Дата</th><th>Город</th><th>№</th><th>Статус</th></tr>'+
    (mine.map(s=>"<tr><td>"+fmtD(s.created)+"</td><td>"+esc((city(s.city)||{}).name||"")+"</td><td>"+esc(s.number)+"</td><td>"+s.status+"</td></tr>").join("")||'<tr><td colspan="4" class="muted">Нет заявок</td></tr>')+"</table>";
  }
  if(tab==="admin"&&isStaff()){
    const pend=S.subs.filter(s=>s.status==="pending");
    body="<h4>Заявки на ТС ("+pend.length+')</h4><table class="data"><tr><th>Автор</th><th>Город</th><th>№</th><th>Модель</th><th></th></tr>'+
    (pend.map(s=>"<tr><td>"+esc(U(s.user).username)+"</td><td>"+esc((city(s.city)||{}).name||"")+"</td><td>"+esc(s.number)+"</td><td>"+esc(model(s.model).name)+'</td><td><button class="btn" onclick="OTT.modSub('+s.id+',1)">Принять</button> <button class="btn" onclick="OTT.modSub('+s.id+',0)">Отклонить</button></td></tr>').join("")||'<tr><td colspan="5" class="muted">Нет заявок</td></tr>')+"</table>"+
    '<div class="box"><a href="list.html">Таблицы ТС</a> · <a href="citymod.html">Модерация городов</a> · <a href="news.html">Новости</a></div>';
  }
  if(tab==="connect"){
    body='<div class="box"><h4>Подключение к Supabase</h4><div class="small muted">Без ключей сайт работает в демо-режиме с сохранением в браузере. С ключами подключается живая БД.</div>'+
    '<div class="formrow"><label>SUPABASE_URL</label><input id="ott_cu" size="52" value="'+esc(CFG.SUPABASE_URL)+'" placeholder="https://xxx.supabase.co"></div>'+
    '<div class="formrow"><label>SUPABASE_ANON_KEY</label><input id="ott_ck" size="52" value="'+esc(CFG.SUPABASE_ANON_KEY)+'"></div>'+
    '<div class="formrow"><label>UPLOAD_URL (воркер)</label><input id="ott_cw" size="52" value="'+esc(CFG.UPLOAD_URL)+'" placeholder="https://ott-upload.xxx.workers.dev"></div>'+
    '<button class="btn primary" onclick="OTT.saveCfg()">Сохранить и подключить</button> <button class="btn" onclick="OTT.reset()">Сбросить демо-данные</button></div>';
  }
  return '<h1>Личный кабинет</h1><div class="filters">'+Object.keys(tabs).map(k=>k===tab?"<b>"+tabs[k]+"</b>":'<a href="lk.html?tab='+k+'">'+tabs[k]+"</a>").join(" · ")+"</div>"+body;
};
P.citymod=function(){
  if(!isStaff())return '<div class="flash err">Только администрация.</div>';
  const pend=S.cities.filter(c=>c.status==="pending");
  return "<h1>Модерация городов · "+pend.length+"</h1>"+(pend.map(c=>'<div class="box"><b>'+esc(c.name)+"</b> ("+esc(c.country)+(c.region?", "+esc(c.region):"")+')</b><div class="small">Виды: '+c.kinds.map(kindName).join(", ")+" · автор: "+esc(U(c.by).username)+" · "+fmtDT(c.created)+"</div>"+(c.desc?'<div class="small">'+esc(c.desc)+"</div>":"")+'<div style="margin-top:7px"><button class="btn primary" onclick="OTT.modCity('+c.id+',1)">Опубликовать для всех</button> <button class="btn" onclick="OTT.modCity('+c.id+',0)">Отклонить</button></div></div>').join("")||'<div class="muted">Нет городов на модерации</div>');
};
P.admin=function(){
  const G={owner:"Руководство (владелец)",admin:"Администраторы",photomod:"Фотомодераторы"};
  let h="<h1>Редколлегия</h1>";
  Object.keys(G).forEach(r=>{h+="<h4>"+G[r]+"</h4>"+(S.users.filter(u=>u.role===r).map(u=>'<div>• <a href="author.html?id='+u.id+'"><b>'+esc(u.username)+"</b></a></div>").join("")||'<div class="muted small">—</div>')});
  const u=me();
  if(u&&u.role==="owner")h+='<h4>Управление ролями (только владелец)</h4><table class="data" style="max-width:660px"><tr><th>Пользователь</th><th>Роль</th><th></th></tr>'+
    S.users.filter(x=>x.role!=="owner").map(x=>'<tr><td>'+esc(x.username)+'</td><td><select id="ott_r_'+x.id+'">'+["user","photomod","admin"].map(r=>'<option value="'+r+'"'+(x.role===r?" selected":"")+">"+{user:"пользователь",photomod:"фотомодератор",admin:"админ"}[r]+"</option>").join("")+'</select></td><td><button class="btn" onclick="OTT.setRole(\''+x.id+'\')">Сохранить</button></td></tr>').join("")+"</table>";
  return h;
};
P.author=function(){
  const u=S.users.find(x=>x.id
