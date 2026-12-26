'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const vd=s=>s?s.slice(8,10)+'/'+s.slice(5,7):'';
const money=(n,c)=>Number(n||0).toLocaleString('vi-VN',{maximumFractionDigits:c==='VND'?0:2})+' '+c;
const mapUrl=q=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q);
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
const safeImg=u=>/^data:image\/(jpeg|png|webp|gif);base64,/.test(u||'')?u:'';
const LISTS=['stops','tickets','hotels','expenses','todos','saved','contacts'];

/* storage: IndexedDB, falls back to memory */
let S={trips:[],cur:null},dbh=null,view='today',sub='menu',day=null;
const openDb=()=>new Promise(res=>{try{const r=indexedDB.open('chuyendi',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)}catch(e){res(null)}});
const dbGet=()=>new Promise(res=>{if(!dbh)return res(null);const r=dbh.transaction('kv').objectStore('kv').get('state');r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null)});
function save(){if(!dbh)return warn();try{const t=dbh.transaction('kv','readwrite');t.objectStore('kv').put(S,'state');t.onerror=t.onabort=warn}catch(e){warn()}}
function say(m){let b=$('#dlg[open] .msg')||$('#toast');b.textContent=m;b.hidden=false;if(b.id==='toast')setTimeout(()=>b.hidden=true,3500)}
function warn(){$('#warn').hidden=false}

function newTrip(name,start,end){return {id:uid(),name,start,end,members:['Mình'],rates:{VND:1},city:'',stops:[],tickets:[],hotels:[],expenses:[],saved:[],contacts:[],
 todos:['Hộ chiếu, visa','Vé đi và về','Đặt khách sạn','Sim hoặc eSIM','Đổi tiền','Thuốc cá nhân','Sạc và ổ cắm'].map(t=>({id:uid(),text:t,who:'',done:false}))}}
const trip=()=>S.trips.find(t=>t.id===S.cur)||null;

/* clean anything loaded from a file */
function clean(t){if(!t||typeof t!=='object'||!t.name)throw 0;const o=Object.assign(newTrip('', '', ''),t);o.id=uid();
 LISTS.forEach(k=>{o[k]=(Array.isArray(o[k])?o[k]:[]).filter(x=>x&&typeof x==='object').map(x=>({...x,id:uid()}))});
 o.members=(Array.isArray(o.members)&&o.members.length?o.members:['Mình']).map(String);o.rates={VND:1,...(o.rates||{})};return o}

function days(t){const set=new Set(t.stops.map(s=>s.date).filter(Boolean));
 if(t.start&&t.end){const d=new Date(t.start+'T12:00'),e=new Date(t.end+'T12:00');for(let i=0;d<=e&&i<120;i++){set.add(iso(d));d.setDate(d.getDate()+1)}}
 return [...set].sort()}

/* forms */
const F={
 stops:['Điểm đến',[['name','Tên địa điểm','text',1],['date','Ngày','date',1],['city','Thành phố'],['time','Giờ','time'],['hours','Giờ mở cửa'],['price','Giá vé'],['note','Lưu ý','area']]],
 tickets:['Vé',[['kind','Loại','select',['Máy bay','Tàu','Xe','Tham quan']],['from','Đi từ','text',1],['to','Đến','text'],['date','Ngày','date'],['dep','Giờ đi','time'],['arr','Giờ đến','time'],['code','Mã đặt chỗ'],['note','Ghi chú','area'],['img','Ảnh vé hoặc mã QR','image']]],
 hotels:['Khách sạn',[['name','Tên khách sạn','text',1],['city','Thành phố'],['in','Nhận phòng','date'],['out','Trả phòng','date'],['address','Địa chỉ'],['note','Ghi chú','area'],['img','Ảnh đặt phòng','image']]],
 expenses:['Khoản chi',[['title','Chi việc gì','text',1],['amount','Số tiền','number',1],['cur','Loại tiền','cur'],['by','Ai trả','member'],['for','Chia cho','members'],['date','Ngày','date']]],
 todos:['Việc cần làm',[['text','Việc','text',1],['who','Ai lo']]],
 saved:['Mục đã lưu',[['title','Tiêu đề','text',1],['date','Gắn vào ngày','date'],['text','Nội dung dán vào','area'],['link','Link'],['img','Ảnh chụp','image']]],
 contacts:['Liên hệ',[['name','Tên','text',1],['role','Vai trò'],['phone','Số điện thoại','tel']]]
};
function field(t,[k,l,type='text',req],v){const id='f_'+k,r=req===1?' required':'';let h;
 const opt=(a,sel)=>a.map(x=>`<option${x===sel?' selected':''}>${esc(x)}</option>`).join('');
 if(type==='area')h=`<textarea id="${id}" name="${k}">${esc(v)}</textarea>`;
 else if(type==='select')h=`<select id="${id}" name="${k}">${opt(req,v)}</select>`;
 else if(type==='cur')h=`<select id="${id}" name="${k}">${opt(Object.keys(t.rates),v)}</select>`;
 else if(type==='member')h=`<select id="${id}" name="${k}">${opt(t.members,v)}</select>`;
 else if(type==='members')return `<label>${l}</label><div class="ck">${t.members.map(m=>`<label><input type="checkbox" name="${k}" value="${esc(m)}"${!v||v.includes(m)?' checked':''}>${esc(m)}</label>`).join('')}</div>`;
 else if(type==='image')h=`<input id="${id}" name="${k}" type="file" accept="image/*">${safeImg(v)?`<img class="att" src="${v}" alt=""><div class="ck"><label><input type="checkbox" name="${k}_del">Xoá ảnh này</label></div>`:''}`;
 else h=`<input id="${id}" name="${k}" type="${type}" value="${esc(v)}"${type==='number'?' step="any" min="0" inputmode="decimal"':''}${r}>`;
 return `<label for="${id}">${l}</label>${h}`}
function shrink(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{const s=Math.min(1,1400/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.8))};i.onerror=rej;i.src=u})}
function dialog(title,body,onsave,ondel){const d=$('#dlg');
 d.innerHTML=`<form><h2 style="margin-top:0">${esc(title)}</h2>${body}<div class="msg" role="alert" hidden></div><button class="main" type="submit">Lưu</button><div class="acts"><button type="button" data-x>Đóng</button>${ondel?'<button type="button" data-d>Xoá</button>':''}</div></form>`;
 d.querySelector('[data-x]').onclick=()=>d.close();
 const del=d.querySelector('[data-d]');if(del)del.onclick=()=>{if(del.dataset.sure){ondel();d.close();save();render()}else{del.dataset.sure=1;del.textContent='Bấm lần nữa để xoá'}};
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(await onsave(new FormData(e.target))===false)return;d.close();save();render()};d.showModal()}
function edit(list,id,preset={}){const t=trip(),[title,fields]=F[list],item=t[list].find(x=>x.id===id),v=item||preset;
 dialog((item?'Sửa ':'Thêm ')+title.toLowerCase(),fields.map(f=>field(t,f,v[f[0]]??(f[2]==='members'?null:''))).join(''),async fd=>{
  const o=item?{...item}:{id:uid()};
  for(const [k,,type] of fields){
   if(type==='members'){o[k]=fd.getAll(k);if(!o[k].length){say('Chọn ít nhất một người để chia.');return false}}
   else if(type==='image'){const f=fd.get(k);if(f&&f.size){try{o[k]=await shrink(f)}catch(e){say('Không đọc được ảnh này.');return false}}else if(fd.get(k+'_del'))o[k]=''}
   else o[k]=String(fd.get(k)||'').trim()}
  if(item)t[list][t[list].indexOf(item)]=o;else{const k=list==='stops'&&o.time?t.stops.findIndex(x=>x.date===o.date&&x.time&&x.time>o.time):-1;if(k<0)t[list].push(o);else t[list].splice(k,0,o)}},item?()=>{t[list]=t[list].filter(x=>x.id!==id)}:null)}

/* money: balances in VND, then who pays whom */
function settle(t){const bal={};t.members.forEach(m=>bal[m]=0);let total=0;
 t.expenses.forEach(e=>{const v=(+e.amount||0)*(+t.rates[e.cur]||0),f=(e.for&&e.for.length?e.for:t.members);total+=v;bal[e.by]=(bal[e.by]||0)+v;f.forEach(m=>bal[m]=(bal[m]||0)-v/f.length)});
 const d=Object.entries(bal).filter(x=>x[1]<-.5).map(x=>[x[0],-x[1]]),c=Object.entries(bal).filter(x=>x[1]>.5),out=[];
 let i=0,j=0;while(i<d.length&&j<c.length){const m=Math.min(d[i][1],c[j][1]);out.push([d[i][0],c[j][0],m]);d[i][1]-=m;c[j][1]-=m;if(d[i][1]<.5)i++;if(c[j][1]<.5)j++}
 return {total,out}}

/* views */
const btn=(a,l,arg='',cls='')=>`<button type="button" class="${cls}" data-a="${a}" data-v="${esc(arg)}">${l}</button>`;
const card=(body,extra='')=>`<div class="card ${extra}">${body}</div>`;
const empty=t=>`<div class="card empty">${t}</div>`;
const img=u=>safeImg(u)?`<img class="att" src="${u}" alt="Ảnh đính kèm">`:'';
const stopCard=s=>card(`<div class="row"><div class="grow"><b>${esc(s.name)}</b><div class="sub">${[s.time,s.city,s.hours,s.price].filter(Boolean).map(esc).join(' · ')}</div>${s.note?`<div class="sub">${esc(s.note)}</div>`:''}</div></div><div class="acts"><a class="btn" target="_blank" rel="noopener" href="${mapUrl(s.map||s.name+' '+(s.city||''))}">Bản đồ</a>${btn('edit','Sửa','stops:'+s.id)}</div>`);
const savedCard=x=>card(`<b>${esc(x.title)}</b>${x.date?`<div class="sub">Ngày ${vd(x.date)}</div>`:''}${x.text?`<div style="white-space:pre-wrap">${esc(x.text)}</div>`:''}${img(x.img)}<div class="acts">${safeUrl(x.link)?`<a class="btn" target="_blank" rel="noopener" href="${esc(x.link)}">Mở link</a>`:''}${btn('edit','Sửa','saved:'+x.id)}</div>`);
const byDate=(a,k,k2)=>[...a].sort((x,y)=>((x[k]||'')+(x[k2]||'')).localeCompare((y[k]||'')+(y[k2]||'')));
const head=(t,title,s)=>`<div class="top"><span class="sub">${esc(t.name)}</span>${btn('trips','Đổi chuyến')}</div><h1>${title}</h1><div class="sub">${s||''}</div>`;

const V={
 trips(){return `<h1>Chuyến đi của tôi</h1>${S.trips.map(t=>card(`<b>${esc(t.name)}</b><div class="sub">${vd(t.start)} đến ${vd(t.end)} · ${t.members.length} người</div><div class="acts">${btn('open','Mở',t.id)}${btn('settings','Cài đặt',t.id)}</div>`)).join('')||empty('Chưa có chuyến nào.')}
  ${btn('new','Tạo chuyến mới','','main')}${window.SEED&&!S.trips.some(t=>t.seed)?btn('seed','Nạp chuyến Ai Cập từ file','','main'):''}<div class="acts">${btn('import','Nhập file sao lưu')}${S.trips.length&&window.PWA?btn('export','Sao lưu dữ liệu'):''}</div>`},
 today(t){const now=iso(new Date()),ds=days(t),d=ds.includes(now)?now:ds[0],st=t.stops.filter(s=>s.date===d),todo=t.todos.filter(x=>!x.done).length;
  return head(t,d===now?'Hôm nay':now>(t.end||'')?'Chuyến đã đi':'Sắp đi',d?`${d===now?'':'Ngày đầu · '}${vd(d)}${st[0]&&st[0].city?' · '+esc(st[0].city):''}`:'')+`<h2>Lịch trình</h2>${st.map(stopCard).join('')||empty('Chưa có điểm đến cho ngày này.')}
  <h2>Cần xem</h2>${card(`<div class="acts" style="margin:0">${btn('go',`Checklist (${todo} việc)`,'todos')}${btn('go','Đã lưu','saved')}${btn('go','Thời tiết','weather')}</div>`)}`},
 plan(t){const ds=days(t);if(!ds.includes(day))day=ds[0]||null;const st=t.stops.filter(s=>s.date===day),sv=t.saved.filter(x=>x.date&&x.date===day);
  return head(t,'Lịch trình',`${ds.length} ngày`)+`<div class="chips">${ds.map((d,i)=>btn('day',`Ngày ${i+1} · ${vd(d)}`,d,d===day?'on':'')).join('')}</div>${st.map(stopCard).join('')||empty('Ngày này chưa có gì.')}${sv.length?'<h2>Đã lưu cho ngày này</h2>'+sv.map(savedCard).join(''):''}${btn('add','Thêm điểm đến','stops','main')}`},
 tickets(t){return head(t,'Vé và chỗ ở')+`<h2>Vé</h2>${byDate(t.tickets,'date','dep').map(x=>card(`<b>${esc(x.from)}${x.to?' → '+esc(x.to):''}</b><div class="sub">${[x.kind,vd(x.date),x.dep&&(x.dep+(x.arr?' - '+x.arr:'')),x.code&&'Mã '+x.code].filter(Boolean).map(esc).join(' · ')}</div>${x.note?`<div class="sub">${esc(x.note)}</div>`:''}${img(x.img)}<div class="acts">${btn('edit','Sửa','tickets:'+x.id)}</div>`)).join('')||empty('Chưa có vé.')}${btn('add','Thêm vé','tickets','main')}
  <h2>Khách sạn</h2>${byDate(t.hotels,'in').map(x=>card(`<b>${esc(x.name)}</b><div class="sub">${esc(x.city)} · ${vd(x.in)} đến ${vd(x.out)}</div>${x.note?`<div class="sub">${esc(x.note)}</div>`:''}${img(x.img)}<div class="acts"><a class="btn" target="_blank" rel="noopener" href="${mapUrl(x.address||x.name+' '+(x.city||''))}">Bản đồ</a>${btn('edit','Sửa','hotels:'+x.id)}</div>`)).join('')||empty('Chưa có khách sạn.')}${btn('add','Thêm khách sạn','hotels','main')}`},
 money(t){const {total,out}=settle(t);return head(t,'Chi phí',`Tổng ${money(total,'VND')} · ${t.members.length} người`)+`<h2>Ai trả ai</h2>${out.length?card(out.map(([a,b,v])=>`<div class="top"><span>${esc(a)} → ${esc(b)}</span><b>${money(Math.round(v),'VND')}</b></div>`).join('')):empty('Chưa ai nợ ai.')}
  <h2>Các khoản</h2>${byDate(t.expenses,'date').reverse().map(e=>card(`<div class="top"><b>${esc(e.title)}</b><b>${money(e.amount,esc(e.cur))}</b></div><div class="sub">${esc(e.by)} trả · chia ${(e.for||t.members).length} người · ${vd(e.date)}</div><div class="acts">${btn('edit','Sửa','expenses:'+e.id)}</div>`)).join('')||empty('Chưa có khoản chi.')}${btn('add','Thêm khoản chi','expenses','main')}<div class="acts">${btn('settings','Thành viên và tỉ giá',t.id)}</div>`},
 more(t){const back=`<div class="acts">${btn('go','← Quay lại','menu')}</div>`;
  if(sub==='todos')return head(t,'Checklist')+back+t.todos.map(x=>card(`<div class="row">${btn('tick',x.done?'✓':'',x.id,'check'+(x.done?' main':''))}<div class="grow"><b>${esc(x.text)}</b><div class="sub">${esc(x.who)}</div></div>${btn('edit','Sửa','todos:'+x.id)}</div>`,x.done?'done':'')).join('')+btn('add','Thêm việc','todos','main');
  if(sub==='saved')return head(t,'Đã lưu','Review, mẹo, ảnh chụp')+back+(t.saved.map(savedCard).join('')||empty('Dán review hoặc ảnh chụp vào đây.'))+btn('add','Lưu mục mới','saved','main');
  if(sub==='contacts')return head(t,'Danh bạ')+back+(t.contacts.map(c=>card(`<b>${esc(c.name)}</b><div class="sub">${esc(c.role)} ${esc(c.phone)}</div><div class="acts">${c.phone?`<a class="btn" href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">Gọi</a>`:''}${btn('edit','Sửa','contacts:'+c.id)}</div>`)).join('')||empty('Chưa có liên hệ.'))+btn('add','Thêm liên hệ','contacts','main');
  if(sub==='weather')return head(t,'Thời tiết','Cần mạng để cập nhật')+back+(!window.PWA?empty('Bản dùng thử trên link này không tải được thời tiết. Bản cài lên iPhone mới có.'):`<label for="city">Thành phố</label><input id="city" value="${esc(t.city)}" placeholder="Cairo">${btn('wx','Xem thời tiết','','main')}<div id="wx">${wxHtml(t.wx)}</div>`);
  return head(t,'Cẩm nang')+[['todos','Checklist'],['saved','Đã lưu'],['contacts','Danh bạ'],['weather','Thời tiết']].map(([k,l])=>card(btn('go',l,k,'main'))).join('')+`<div class="acts">${window.PWA?btn('export','Sao lưu dữ liệu'):''}${btn('import','Nhập file sao lưu')}</div>`}
};
const SKY=c=>c===0?'Trời quang':c<4?'Có mây':c<50?'Sương mù':c<70?'Mưa':c<80?'Tuyết':c<95?'Mưa rào':'Dông';
function wxHtml(w){if(!w)return '';return `<h2>${esc(w.name)}</h2><div class="sub">Cập nhật ${esc(w.at)}</div>`+w.days.map(d=>card(`<div class="top"><span>${vd(d.d)} · ${SKY(d.c)}</span><b>${d.lo}° / ${d.hi}°</b></div>`)).join('')}
async function weather(){const t=trip(),q=$('#city').value.trim();if(!q)return;t.city=q;$('#wx').innerHTML=empty('Đang tải...');
 try{const g=await(await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=vi&name='+encodeURIComponent(q))).json(),p=g.results&&g.results[0];
  if(!p){$('#wx').innerHTML=empty('Không tìm thấy thành phố này.');return}
  const f=await(await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`)).json();
  t.wx={name:p.name,at:new Date().toLocaleString('vi-VN'),days:f.daily.time.map((d,i)=>({d,c:f.daily.weather_code[i],hi:Math.round(f.daily.temperature_2m_max[i]),lo:Math.round(f.daily.temperature_2m_min[i])}))};save();$('#wx').innerHTML=wxHtml(t.wx)}
 catch(e){$('#wx').innerHTML=empty('Chưa tải được. Kiểm tra mạng rồi thử lại.')+wxHtml(t.wx)}}

function settings(id){const t=S.trips.find(x=>x.id===id);
 dialog('Cài đặt chuyến',`<label for="n">Tên chuyến</label><input id="n" name="name" value="${esc(t.name)}" required><label for="a">Ngày đi</label><input id="a" name="start" type="date" value="${esc(t.start)}"><label for="b">Ngày về</label><input id="b" name="end" type="date" value="${esc(t.end)}">
 <label for="m">Thành viên (cách nhau bằng dấu phẩy)</label><input id="m" name="members" value="${esc(t.members.join(', '))}"><label for="r">Tỉ giá ra VND, mỗi dòng một loại</label><textarea id="r" name="rates">${Object.entries(t.rates).filter(([k])=>k!=='VND').map(([k,v])=>esc(k+' = '+v)).join('\n')}</textarea>`,
 fd=>{const m=[...new Set(String(fd.get('members')).split(',').map(x=>x.trim()).filter(Boolean))];
  const used=new Set(t.expenses.flatMap(e=>[e.by,...(e.for||[])]));const lost=[...used].filter(x=>!m.includes(x));
  if(lost.length){say(lost.join(', ')+' đang có trong khoản chi, nên chưa xoá hay đổi tên được.');return false}
  const rates={VND:1};for(const line of String(fd.get('rates')).split('\n')){if(!line.trim())continue;const x=line.match(/^\s*([A-Za-z]{3})\s*=\s*([\d.]+)\s*$/);if(!x||!+x[2]){say('Tỉ giá viết như: USD = 26000');return false}rates[x[1].toUpperCase()]=+x[2]}
  const gone=t.expenses.find(e=>!rates[e.cur]);if(gone){say('Loại tiền '+gone.cur+' đang dùng trong khoản chi.');return false}
  Object.assign(t,{name:String(fd.get('name')).trim(),start:fd.get('start'),end:fd.get('end'),members:m.length?m:['Mình'],rates})},
 ()=>{S.trips=S.trips.filter(x=>x.id!==id);if(S.cur===id){S.cur=null;view='trips'}})}

async function exportData(){const blob=new Blob([JSON.stringify({app:'chuyendi',trips:S.trips})],{type:'application/json'}),name='chuyen-di-sao-luu.json';
 const file=new File([blob],name,{type:'application/json'});
 if(/iPhone|iPad/.test(navigator.userAgent)&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function importData(){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{try{const j=JSON.parse(await i.files[0].text()),add=j.trips.map(clean);S.trips.push(...add);save();render();say('Đã thêm '+add.length+' chuyến.')}catch(e){say('File này không phải file sao lưu của app.')}};i.click()}

const A={
 trips(){view='trips'},open(v){S.cur=v;view='today';day=null;save()},go(v){if(v==='menu'){sub='menu'}else{view='more';sub=v}},
 day(v){day=v},add(v){edit(v,null,v==='stops'?{date:day}:v==='expenses'?{date:iso(new Date()),by:trip().members[0]}:{})},
 edit(v){const [l,id]=v.split(':');edit(l,id)},tick(v){const x=trip().todos.find(x=>x.id===v);x.done=!x.done;save()},
 settings(v){settings(v)},wx(){weather();return false},export(){exportData();return false},import(){importData();return false},
 seed(){const t=clean(window.SEED);t.seed=true;S.trips.push(t);S.cur=t.id;view='plan';day=null;save()},
 new(){dialog('Chuyến mới','<label for="n">Tên chuyến</label><input id="n" name="name" required placeholder="Đà Nẵng"><label for="a">Ngày đi</label><input id="a" name="start" type="date" required><label for="b">Ngày về</label><input id="b" name="end" type="date" required>',
  fd=>{if(fd.get('end')<fd.get('start')){say('Ngày về phải sau ngày đi.');return false}const t=newTrip(String(fd.get('name')).trim(),fd.get('start'),fd.get('end'));S.trips.push(t);S.cur=t.id;view='plan';day=null});return false}
};
function render(){const t=trip();if(!t)view='trips';
 $('main').innerHTML=V[view](t);const n=$('nav');n.hidden=view==='trips';
 n.innerHTML=[['today','Hôm nay'],['plan','Lịch trình'],['tickets','Vé'],['money','Chi phí'],['more','Cẩm nang']].map(([k,l])=>btn('tab',l,k,view===k?'on':'')).join('')}
A.tab=v=>{view=v;sub='menu';scrollTo(0,0)};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;if(A[b.dataset.a](b.dataset.v)!==false)render()});
(async()=>{dbh=await openDb();if(!dbh)warn();const s=await dbGet();if(s&&Array.isArray(s.trips))S=s;render();
 if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
 if(window.PWA&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})})();
