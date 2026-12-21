import {now,upcoming,store,calendarFile,validTime,instant} from './domain'
import '@fontsource-variable/inter'
import {languages,translate} from './lang'
import {createIcons,House,CalendarDays,MapPin,Bell,UserRound,Clock3,ChevronRight,ChevronLeft,ChevronDown,ArrowRight,GraduationCap,BookOpen,Microscope,Users,Stethoscope,ClipboardList,Globe,Menu,ChartColumn,X,CalendarRange,Building2,Plus,Check,FlaskConical} from 'lucide'
const icons={House,CalendarDays,MapPin,Bell,UserRound,Clock3,ChevronRight,ChevronLeft,ChevronDown,ArrowRight,GraduationCap,BookOpen,Microscope,Users,Stethoscope,ClipboardList,Globe,Menu,ChartColumn,X,CalendarRange,Building2,Plus,Check,FlaskConical}
// Only demo sessions may use the local fixture store.
function demoSession(id){
 if(!roles[Number(id)]) throw new RangeError()
 return {provider:'demo',role:Number(id)}
}
const $=q=>document.querySelector(q),dialog=$('dialog'),root=$('#app')
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const dt=d=>new Date(d+'T12:00'),add=(d,n)=>{let a=dt(d);a.setDate(a.getDate()+n);return iso(a)},range=n=>Array.from({length:n},(_,i)=>i),monday=d=>add(d,-((dt(d).getDay()+6)%7))
let today=now().slice(0,10)
const types=['Lecture','Laboratory','Seminar','Clinical class','Elective','Examination'],symbols=['BookOpen','Microscope','Users','Stethoscope','GraduationCap','ClipboardList'],places=['Collegium A','Biomedical Center','Hospital A','Hospital B','Library'],rooms=['201','104','312','208','105'],teachers=['Dr. Marek Nowak','Dr. Julia Lis','Prof. Adam Kowal'],groups=['M2','M2/A','M2/A/1','M2/A/2','M2/B'],roles=['Student','Employee','Administrator'],names=['Anna Kowalska','Marek Nowak','Ewa Lis']
function seed(){
let events=[]
for(let n=-7;n<28;n++){
if(n && dt(add(today,n)).getDay()%6===0)continue
let titles=['Human Anatomy','Biochemistry','Medical Physiology','Internal Medicine','Medical Ethics','Histology']
for(let j of n===0?[0,1,2,3]:[0,1,2]){
let k=n%7===0?j:(Math.abs(n)+j)%6
events.push({id:events.length+1,name:titles[k],type:types[k],date:add(today,n),start:['09:00','11:00','13:30','15:30'][j],end:['10:30','12:30','15:00','17:00'][j],place:places[k%5],teacher:teachers[j%3],group:groups[j%3],series:n%7===0?j+1:null,done:n<0,async:false})
}}
let changes=events.filter(e=>e.date>=today).slice(0,6).filter((_,i)=>[0,2,4].includes(i)).map((e,i)=>({after:e,before:i===1?{...e,start:'13:00',end:'14:30'}:{...e,place:places[i+1]},reason:i===1?'Staff meeting':'Room maintenance',stamp:Date.now()-(i+1)*3600000}))
return {events,changes,jobs:[],joined:[],read:[0,0,0]}
}
let db=store.read()||seed(),role=Number(sessionStorage.demo),page=role===2?'Calendar':'Home',day=today,mode='Day',lang=Number(localStorage.language||0),theme=localStorage.theme||'System',collapsed=false,filters={},selected=[],from=add(today,-7),to=add(today,7),detail='',t,locale
function save(){store.write(db)}
save()
const fmt=(d,options={weekday:'long',month:'long',day:'numeric',year:'numeric'})=>dt(d).toLocaleDateString(locale,options)
const time=v=>new Date('2000-01-01T'+v).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const hours=e=>e.async?t('Asynchronous'):time(e.start)+' – '+time(e.end)
const room=e=>e.async?'Online':e.place+' · '+t('Room')+' '+rooms[places.indexOf(e.place)]
const icon=n=>`<i data-lucide="${n}"></i>`
const btn=(a,s,c='',label='')=>`<button data-a="${a}" class="${c}" ${label?`aria-label="${t(label)}"`:''}>${s}</button>`
const arrow=icon('ChevronRight'),link=(a,s)=>btn(a,t(s)+' '+icon('ArrowRight'),'link')
const field=(s,v,type='text',extra='required')=>`<label>${t(s)}<input name="${s}" value="${esc(v)}" type="${type}" ${extra}></label>`
const select=(s,arr,val,id=s)=>`<label>${t(s)}<select name="${id}">${arr.map(x=>`<option value="${x}" ${x===val?'selected':''}>${t(x)}</option>`).join('')}</select></label>`
const empty=()=>`<p class="empty">${t('No results')}</p>`
const belongs=e=>role===2|| (role===1?e.teacher===teachers[0]:e.group!=='M2/B'&&(e.type!=='Elective'||db.joined.includes(e.name)))
const events=()=>db.events.filter(belongs).filter(e=>role!==2||Object.entries(filters).every(([k,v])=>v==='All'||e[k]===v||k==='group'&&e.group.startsWith(v+'/'))).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))
const get=id=>db.events.find(e=>e.id==id)
const changes=()=>db.changes.map((x,i)=>({...x,i})).filter(x=>belongs(x.after)||x.before&&belongs(x.before)).sort((a,b)=>urgent(b)-urgent(a))
const urgent=x=>+([x.before,x.after].some(e=>e&&e.date>=today&&e.date<=add(today,1)))
function shell(){
let nav=['Home','Calendar','Campus','Notifications','Profile','Requests','Reports'].map((p,i)=>i===4||i===5&&!role||i===6&&role!==2?'':btn(p,icon(['House','CalendarDays','MapPin','Bell','','ClipboardList','ChartColumn'][i])+`<span>${t(p)}</span>`+(i===3&&changes().some(unread)?'<b class="dot"></b>':''),page===p?'on':'',p)).join('')
return `<header><div class="bar">${role===2?btn('collapse',icon('Menu'),'','Menu'):''}${btn('Home',`<b class="logo">${icon('CalendarDays')}</b><strong>GUMed <em>Schedule</em></strong>`,'brand')}<nav>${nav}${btn('Profile',icon('UserRound')+t('Profile'),'mobile')}</nav><div class="tools">${btn('language',icon('Globe')+languages[lang]+icon('ChevronDown'),'',t('Language')+' '+languages[lang])}${btn('Profile',`<span class="sr">${t("Profile")}</span><b class="avatar">${names[role].split(' ').map(n=>n[0]).join('')}</b><span>${names[role]}<small>${t(roles[role])} · Demo</small></span>${icon('ChevronDown')}`,'profile')}</div></div></header>`
}
function badge(e){return `<span class="tag c${types.indexOf(e.type)}">${t(e.type)}</span>`}
function card(e){let k=types.indexOf(e.type)
return `<div class="row">${role===2?`<input aria-label="${t('Select')} ${esc(e.name)}" type="checkbox" data-id="${e.id}" ${selected.includes(e.id)?'checked':''}>`:''}${btn('event:'+e.id,`<span class="times">${e.async?t('Asynchronous'):time(e.start)+'<small>'+time(e.end)+'</small>'}</span><b class="tile c${k}">${icon(symbols[k])}</b><span class="grow"><strong>${esc(e.name)}</strong><small>${icon('MapPin')} ${room(e)} ${role?' · '+e.group:''}</small></span>${badge(e)}${arrow}`,'event')}</div>`}
function list(d){
 const items=events().filter(e=>e.date===d)
 if(!items.length)return empty()
 const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3))
 let end
 return '<div class="timeline">'+items.map(e=>{
   const gap=e.async?0:minutes(e.start)-end
   if(!e.async)end=Math.max(end||0,minutes(e.end))
   const pause=gap>0?`<div class="pause">${t('Break')} · ${new Intl.NumberFormat(locale,{style:'unit',unit:'minute'}).format(gap)}</div>`:''
   return pause+card(e)
 }).join('')+'</div>'
}
let unreadOnly=false
const noticeId=x=>db.changes.length-x.i
const unread=x=>noticeId(x)>db.read[role]&&!db.seen?.[role]?.includes(noticeId(x))
function inbox(){
 const all=changes(),pending=all.filter(unread)
 return `<article><div class="between"><div class="switch">${btn('all',t('All'),!unreadOnly?'active':'')}${btn('unread',t('Unread')+' ('+pending.length+')',unreadOnly?'active':'')}</div>${btn('read',t('Mark all as read'),'link')}</div>${(unreadOnly?pending:all).map(note).join('')||empty()}</article>`
}
function week(){return `<div class="week">${range(7).map(i=>{let d=add(monday(day),i);return btn('date:'+d,`${fmt(d,{weekday:'short'})}<b>${+d.slice(-2)}</b><i class="${events().some(e=>e.date===d)?'has':''}"></i>`,day===d?'active':'',fmt(d,{weekday:'short'})+(+d.slice(-2))+' '+fmt(d))}).join('')}</div>`}
const controls=()=>`<div class="flex">${btn('prev',icon('ChevronLeft'),'','Back')}${btn('today',t('Today'),'outline')}${btn('next',arrow,'','Next')}</div>`
function home(){
let e=events().find(upcoming)
return `<div class="grid"><section>${e?`<article class="hero"><div class="eyebrow"><i></i>${t('Up next')} <span>${t(e.type)}</span></div><h2>${esc(e.name)}</h2><p>${icon('Clock3')} ${e.date===today?'':fmt(e.date)+' · '}${hours(e)}</p><p>${icon('MapPin')} ${room(e)} ${role?' · '+e.group:''}</p>${btn('event:'+e.id,t('View details')+icon('ArrowRight'),'white')}</article>`:''}
<article><div class="between"><div><small>${t('Daily agenda')}</small><h2>${fmt(day,{weekday:'short',day:'numeric',month:'long'})}</h2></div>${controls()}</div>${week()}${list(day)}</article></section>
<aside><article><div class="between"><h2>${t('Recent changes')}</h2>${btn('Notifications',t('View all'),'link')}</div>${changes().slice(0,3).map(note).join('')||empty()}</article>
<article class="elect"><b class="tile">${icon(role?'ClipboardList':'GraduationCap')}</b><h2>${t(role?'Requests':'Elective courses')}</h2>${link(role?'Requests':'electives',role?'View all':'Browse courses')}<div class="books"><i></i><i></i><i></i></div></article></aside></div>`
}
function note(x){let {before:b,after:a,stamp}=x,move=b&&b.place!==a.place,clock=b&&(b.start!==a.start||b.end!==a.end)
let val=e=>move?t('Room')+' '+rooms[places.indexOf(e.place)]:clock?time(b.start===a.start?e.end:e.start):b&&b.name!==a.name?esc(e.name):b&&b.teacher!==a.teacher?e.teacher:b&&b.group!==a.group?e.group:b&&b.type!==a.type?t(e.type):fmt(e.date,{month:'short',day:'numeric'})
return btn('note:'+x.i,`<b class="tile ${move?'orange':'c0'}">${icon(move?'MapPin':'Clock3')}</b><span class="grow"><strong>${esc(a.name)}</strong><small>${b?t(move?'Room':clock?'Time':'Schedule')+' '+t('changed'):t('New event')}</small><div class="diff">${b?'<s>'+val(b)+'</s>'+icon('ArrowRight'):''}${val(a)}</div></span><small>${new Date(stamp).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}</small>` ,unread(x)?'note unseen':'note')}

function term(date){
 const m=+date.slice(5,7),y=+date.slice(0,4)
 return m>=10||m<3?(m<3?y-1:y)+' W':y+' S'
}
function calendar(){
let days=mode==='Day'?[day]:mode==='Week'?range(7).map(i=>add(monday(day),i)):Array.from(new Set(events().filter(e=>e.date>=day).map(e=>e.date)))
return `<article><div class="between"><div class="flex wrap">${['Day','Week','Month','Agenda'].map(m=>btn('mode:'+m,t(m),mode===m?'active':'')).join('')}</div>${btn('export','ICS','outline')}${role?'':link('electives','Elective courses')}</div>
<div class="between"><h2>${fmt(day,mode==='Month'?{month:'long',year:'numeric'}:undefined)}</h2>${controls()}</div>
${mode==='Month'?`<div class="month">${range(42).map(i=>{let d=add(monday(day.slice(0,8)+'01'),i);return btn('date:'+d,dt(d).getDate()+events().filter(e=>e.date===d).map(e=>`<small class="c${types.indexOf(e.type)}">${esc(e.name)}</small>`).join(''),d===day?'on':'',fmt(d))}).join('')}</div>`:(mode==='Day'?week():'')+(days.map(d=>(mode==='Day'?'':'<h3>'+fmt(d)+'</h3>')+list(d)).join('')||empty())}</article>`
}
function adminBar(){return `<article class="filters flex wrap">${Object.entries({place:places,group:groups,teacher:teachers,type:types}).map(([k,a],i)=>select(['Location','Group','Lecturer','Type'][i],['All',...a],filters[k],'filter-'+k)).join('')}${btn('new',icon('Plus')+t('New event'),'primary')}${btn('bulk',t('Edit')+' ('+selected.length+')','outline')}${btn('inspect',t('Conflicts'),'outline')}</article>`}
function summary(e){return e?`<h3>${esc(e.name)}</h3>${badge(e)}<p>${fmt(e.date)} · ${hours(e)}</p><p>${room(e)}</p><p>${e.teacher} · ${e.group}</p>`:'—'}
function compare(x){return `<div class="compare"><section>${t('Previous')}${summary(x.before)}</section><section>${t('Updated')}${summary(x.after)}</section></div><p>${t('Reason')} · ${esc(x.reason)}</p><p>${t('Unit')} · Faculty of Medicine</p>${x.stamp?`<p>${t('Published')} · ${new Date(x.stamp).toLocaleString(locale)}</p>`:''}`}
function conflicts(arr){
let out=[]
arr.forEach((a,i)=>arr.slice(i+1).forEach(b=>{
if(a.async||b.async||a.date!==b.date||a.end<=b.start||b.end<=a.start)return
let keys=['place','teacher','group'].filter(k=>a[k]===b[k]||k==='group'&&(a.group.startsWith(b.group+'/')||b.group.startsWith(a.group+'/')))
if(keys.length)out.push({ids:[a.id,b.id],html:`<p class="danger">${fmt(a.date)} · ${esc(a.name)} / ${esc(b.name)} · ${keys.map(k=>a[k]).join(', ')}</p>`})
}))
return out}
function jobPanel(i){
let j=db.jobs[i],ids=j.items.map(x=>x.after.id),arr=db.events.filter(e=>!ids.includes(e.id)).concat(j.items.map(x=>x.after))
let errors=conflicts(arr).filter(x=>x.ids.some(id=>ids.includes(id))).map(x=>x.html).join('')
let stale=j.items.some(x=>x.before&&JSON.stringify(get(x.before.id))!==JSON.stringify(x.before))
modal('Preview',j.items.map(compare).join('')+`<h3>${t(j.status)}</h3>`+(role===2&&['Pending','Draft'].includes(j.status)?(stale?t('Outdated'):errors||btn('publish:'+i,t('Publish'),'primary'))+btn('reject:'+i,t('Reject')):''))
}
let editing=[]
function editor(ids){
editing=ids.map(get)
let e=editing[0]||{name:'',date:day,start:'09:00',end:'10:30'},multi=ids.length>1
modal(!ids.length?'New event':role===1?'Request change':'Edit',editing.map(summary).join('')+`<form class="form">${multi?'':field('Name',e.name,'text','required pattern=".*\\S.*"')+select('Type',types,e.type)+field('Date',e.date,'date')+field('From',e.start,'time')+field('To',e.end,'time')+select('Group',groups,e.group)+`<label><input name="async" type="checkbox" ${e.async?'checked':''}>${t('Asynchronous')}</label>`}
${select('Location',places,e.place)}${select('Lecturer',teachers,e.teacher)}
${!ids.length?field('Weekly',1,'number','min="1" max="52" required'):e.series&&!multi?`<label><input type="checkbox" name="series">${t('Entire series')}</label>`:''}
${field('Reason','','text','required pattern=".*\\S.*"')}<button class="primary">${t(role===1?'Request change':'Save')} · ${t(role===1?'Pending':'Draft')}</button></form>`)
}
dialog.onsubmit=ev=>{
ev.preventDefault()
let v=Object.fromEntries(new FormData(ev.target)),e=editing[0],id=Date.now(),multi=editing.length>1
if(!multi&&(!validTime(v.Date,v.From)||!validTime(v.Date,v.To)||v.From>=v.To)){let f=ev.target.elements.To;f.setCustomValidity(t('Invalid time'));f.reportValidity();ev.target.oninput=()=>f.setCustomValidity('');return}
let sources=v.series?db.events.filter(a=>a.series===e.series):e?editing:range(+v.Weekly).map(()=>null)
if(role===1&&sources.some(a=>!belongs(a)))return modal('Group',t('Entire series')+' · '+t('Administrator'))
let items=sources.map((a,i)=>{
let after={...a,place:v.Location,teacher:v.Lecturer}
if(!multi)Object.assign(after,{id:a?.id||id+i,name:v.Name,date:add(v.Date,a?Math.round((dt(a.date)-dt(e.date))/86400000):7*i),start:v.From,end:v.To,teacher:v.Lecturer,type:v.Type,group:v.Group,async:!!v.async,series:a?a.series:+v.Weekly>1?id:null,done:a?.done||false})
return {before:a,after,reason:v.Reason}
})
db.jobs.unshift({items,status:role===1?'Pending':'Draft'})
selected=[];page='Requests';finish();jobPanel(0)
}
const reports=()=>events().filter(e=>e.date>=from&&e.date<=to)
const duration=e=>(instant(e.date,e.end)-instant(e.date,e.start))/3600000
function report(){
let data=reports()
return `<article><div class="flex wrap">${field('From',from,'date')}${field('To',to,'date')}${btn('csv','CSV','primary')}</div><div class="compare">${['Planned','Completed'].map((m,i)=>btn('metric:'+m,`${t(m)} · ${t('Hours')}<h2>${data.reduce((s,e)=>s+(!i||e.done?duration(e):0),0).toLocaleString(locale)}</h2>Σ (${t('To')} − ${t('From')}) · ${t(i?'Completed':'All')}`,detail===m?'on':'outline')).join('')}</div>
<div style="overflow:auto"><table><thead><tr>${['Name','Date','Hours','Completed'].map(k=>'<th>'+t(k)+'</th>').join('')}</tr></thead><tbody>${data.filter(e=>detail!=='Completed'||e.done).map(e=>`<tr><td>${btn('event:'+e.id,esc(e.name),'link')}</td><td>${fmt(e.date)}</td><td>${duration(e).toLocaleString(locale)}</td><td>${e.done?'✓':'—'}</td></tr>`).join('')}</tbody></table></div></article>`}
function body(){
switch(page){
case 'Home':return home()
case 'Calendar':return calendar()
case 'Campus':return `<article>${field('Search','','search','')}<p>Demo · ${t('Location')}</p>${places.map((p,i)=>btn('place:'+i,icon('Building2')+p+' · '+rooms[i]+arrow,'row place')).join('')}</article>`
case 'Profile':return `<article><h2>${names[role]}</h2><p>Demo · ${t(roles[role])} · Europe/Warsaw</p>${select('Language',languages,languages[lang])}${select('Appearance',['System','Light','Dark'],theme)}<p>${btn('accounts',t('Select account'),'primary')}${btn('logout',t('Logout'))}${btn('reset',t('Reset demo'))}</p></article>`
case 'Reports':return report()
case 'Requests':return `<article>${db.jobs.map((j,i)=>role===2||j.items.some(x=>x.before&&belongs(x.before))&&j.status!=='Draft'?btn('job:'+i,esc(j.items[0].after.name)+' · '+t(j.status)+arrow,'row'):'').join('')||empty()}</article>`
case 'Notifications':return inbox()
}}
function render(){
t=translate(lang);locale=languages[lang].toLowerCase();document.documentElement.lang=locale
document.body.className=(role===2?'admin ':'')+(collapsed?'mini ':'')+(theme==='Dark'||theme==='System'&&matchMedia('(prefers-color-scheme:dark)').matches?'dark':'')
root.innerHTML=shell()+`<main><div class="heading"><h1>${page==='Home'?t('Good morning')+', '+names[role].split(' ')[0]:t(page)}</h1><div>${icon('CalendarDays')} ${fmt(today)}</div></div>${role===2&&['Home','Calendar','Reports'].includes(page)?adminBar():''}${body()}</main>`
createIcons({icons})
}
let timer
function finish(){save();dialog.close();render();$('#toast').textContent=t('Saved');clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2000)}
function modal(title,html){
dialog.innerHTML=`<div class="between"><h2 id="title">${t(title)}</h2>${btn('close',icon('X'),'','Close')}</div>${html}`
dialog.setAttribute('aria-labelledby','title');createIcons({icons});dialog.showModal();dialog.querySelector('button').focus()
}
document.onclick=ev=>{
let action=ev.target.closest('button')?.dataset.a
if(!action)return
let [a,v]=action.split(':'),e=get(v)
switch(a){
case 'logout':sessionStorage.removeItem('demo');location.reload();return
case 'reset':return modal('Reset demo',btn('confirmReset',t('Reset demo'),'primary')+btn('close',t('Cancel')))
case 'confirmReset':db=seed();save();location.reload();return
case 'close':return dialog.close()
case 'collapse':collapsed=!collapsed;break
case 'prev':case 'next':{
let dir=a==='prev'?-1:1
if(page==='Calendar'&&mode==='Month'){let x=dt(day);x.setMonth(x.getMonth()+dir,1);day=iso(x)}
else day=add(day,dir*(page==='Calendar'&&mode==='Day'?1:7));break}
case 'today':day=today;break
case 'date':day=v;mode='Day';break
case 'mode':mode=v;break
case 'language':return modal('Language',select('Language',languages,languages[lang]))
case 'accounts':return modal('Select account',roles.map((r,i)=>btn('role:'+i,'Demo · '+t(r)+' · '+names[i],'row')).join(''))
case 'role':unreadOnly=false;role=demoSession(v).role;sessionStorage.demo=v;page=role===2?'Calendar':'Home';filters={};selected=[];day=today;mode='Day';break
case 'export':return modal('ICS',['Week','Month','Semester','Schedule','Elective courses'].map(k=>btn('ics:'+k,t(k),'row')).join(''))
case 'ics':{
 const items=e?[e]:events().filter(x=>v==='Week'?monday(x.date)===monday(day):v==='Month'?x.date.slice(0,7)===day.slice(0,7):v==='Elective courses'?x.type==='Elective':v==='Semester'?term(x.date)===term(day):true)
 if(!items.length)return modal('ICS',empty())
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([calendarFile(items,room)],{type:'text/calendar;charset=utf-8'}))
 a.download='GUMed.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return
}
case 'event':return modal('Schedule',summary(e)+btn('ics:'+v,'ICS','outline')+(e.async?'':link('place:'+places.indexOf(e.place),'Location'))+(role?btn('edit:'+v,t(role===1?'Request change':'Edit'),'primary'):'')+(role===2&&!e.done?btn('done:'+v,t('Mark completed')):''))
case 'done':db.events=db.events.map(x=>x===e?{...e,done:true}:x);return finish()
case 'place':return modal('Location',`<h3>Demo · ${places[v]}</h3><p>GPS / Address · ${t('Unknown')}</p><p>${t('Entrance')} · ${t('Main')}</p><p>${t('Floor')} · ${rooms[v][0]} · ${t('Room')} ${rooms[v]}</p><p>${t('Access')} · ${t('Lift')}</p>`)
case 'electives':return modal('Elective courses',Array.from(new Set(db.events.filter(e=>e.type==='Elective').map(e=>e.name))).map(n=>{let x=db.events.find(e=>e.name===n&&e.type==='Elective'&&e.date>=today);return x?summary(x)+btn('join:'+x.id,t(db.joined.includes(n)?'Leave':'Join'),'primary'):''}).join('')||empty())
case 'join':db.joined=db.joined.includes(e.name)?db.joined.filter(n=>n!==e.name):db.joined.concat(e.name);return finish()
case 'read':db.read[role]=db.changes.length;return finish()
case 'unread':case 'all':unreadOnly=a==='unread';break
case 'note':{
 const id=db.changes.length-Number(v)
 db.seen??=[[],[],[]]
 if(!db.seen[role].includes(id))db.seen[role].push(id)
 save()
 dialog.onclose=()=>{
   dialog.onclose=null
   render()
   const target=Array.from(root.querySelectorAll('button')).find(b=>b.dataset.a===action)||root.querySelector('[data-a=unread]')
   target?.focus({preventScroll:true})
 }
 return modal('Notifications',compare(db.changes[v]))
}
case 'inspect':return modal('Conflicts',conflicts(db.events).map(x=>x.html).join('')||empty())
case 'edit':return editor([+v])
case 'bulk':return selected.length?editor(selected):modal('Select',t('No results'))
case 'new':return editor([])
case 'job':return jobPanel(+v)
case 'reject':db.jobs[v].status='Rejected';return finish()
case 'publish':{
let j=db.jobs[v]
if(role!==2||!['Draft','Pending'].includes(j.status))return
for(let x of j.items){if(JSON.stringify(x.before)===JSON.stringify(x.after))continue
db.events=db.events.filter(e=>e.id!==x.after.id).concat(x.after)
db.changes.unshift({...x,stamp:Date.now()})}
j.status='Approved';return finish()}
case 'metric':detail=v;break
case 'csv':{
let a=document.createElement('a');a.download='schedule.csv';a.href='data:text/csv;charset=utf-8,'+encodeURIComponent([['Name','Date','From','To','Hours','Completed'].map(t),...reports().map(e=>[e.name,e.date,e.start,e.end,duration(e),e.done])].map(r=>r.map(x=>'"'+String(x).replace(/^([=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\n'));return a.click()}
default:page=a;window.scrollTo(0,0)
}
dialog.close();render();Array.from(document.querySelectorAll('[data-a]')).find(x=>x.dataset.a===action)?.focus({preventScroll:true})
}
document.oninput=({target:f})=>{if(f.name==='Search')document.querySelectorAll('.place').forEach(p=>p.hidden=!p.textContent.toLowerCase().includes(f.value.toLowerCase()))}
document.onchange=({target:f})=>{
let v=f.value,n=f.name
if(!v&&f.type==='date')return; if(n==='Language'){lang=languages.indexOf(v);localStorage.language=lang;dialog.close()}
else if(n==='Appearance')localStorage.theme=theme=v
else if(dialog.open)return
else if(n.startsWith('filter-'))filters[n.slice(7)]=v
else if(n==='From')from=v
else if(n==='To')to=v
else if(f.dataset.id){let id=+f.dataset.id;selected=f.checked?selected.concat(id):selected.filter(i=>i!==id);$('[data-a=bulk]').textContent=t('Edit')+' ('+selected.length+')';return}
render();document.getElementsByName(n)[0]?.focus()
}
window.onstorage=()=>{db=JSON.parse(localStorage.campus);dialog.close();render()}
matchMedia('(prefers-color-scheme:dark)').onchange=render
render()

let tick=now()
setInterval(()=>{
 const stamp=now()
 if(stamp===tick||dialog.open)return
 if(day===today)day=stamp.slice(0,10)
 today=stamp.slice(0,10);tick=stamp
 if(page==='Home'){
 const focus=document.activeElement?.dataset.a
 render()
 if(focus)Array.from(root.querySelectorAll('button')).find(b=>b.dataset.a===focus)?.focus({preventScroll:true})
 }
},10000)
