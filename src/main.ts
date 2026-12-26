import '@fontsource-variable/noto-sans-kr'
import '@fontsource/barlow-condensed/900-italic.css'
import '@fontsource/racing-sans-one'
import './style.css'
import {io} from 'socket.io-client'
import {applyPatch,type RoomPatch} from './room'
import {createElement,Plus,LogIn,ArrowUpRight,Volume2,VolumeX,Maximize,Minimize,CircleHelp,Video,ChevronLeft,ChevronRight,Copy,Users,Flag,LogOut,Trash2,Pencil,Heart,Check,Play,X,Camera,Trophy,Zap,Skull,RotateCcw,ImagePlus, type IconNode} from 'lucide'
import {faceCanvas} from './runner'
import {stage,type Frame} from './stage'
import {attacks,bossNames,bossImpact,simulate,skillTime,terrain,nicknameLimit,initialGoal,extendedGoal,tracks,trackOptions,courseEvents,bonus,avoidAction,type TrackOption,type Profile,type Room,type Runner} from './race'
import {skills} from './effects'
import {duelCaption} from './duels'
import {muted,play,toggleSound,audioScreen,running,getVolume,setVolume,type Channel} from './sound'
import {Music2,AudioLines,UserRound,Crown} from 'lucide'

const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
const root=$('main'),dialog=$<HTMLDialogElement>('dialog')
const icon=(i:IconNode)=>createElement(i).outerHTML
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(act:string,label:string,i:IconNode,css='')=>'<button class="icon '+css+'" data-act="'+act+'" aria-label="'+label+'" title="'+label+'">'+icon(i)+'</button>'
let toastTimer=0
function toast(msg:string){
 $('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>$('#toast').textContent='',3100)
}
let engine:ReturnType<typeof stage>|undefined
try{engine=stage($('#stage'))}catch(e){console.error(e);toast('3D를 시작하지 못했어요. 브라우저의 그래픽 가속을 확인해 주세요.')}
const socket=io()
let room:Room|null=null,sim:ReturnType<typeof simulate>|null=null,offset=0,view='home'
let watched=-1,entrants:(Runner&Profile)[]=[],profiles=new Map<string,Profile>()
let lastHud=0,lastCue='',camera=0
const defaultFaces=new Map<number,string>()
function face(i:number){
 if(!defaultFaces.has(i))defaultFaces.set(i,faceCanvas(i).toDataURL())
 return defaultFaces.get(i)!
}
const pad=(n:number)=>String(n).padStart(2,'0')
const profile=(p:Runner)=>profiles.get(p.id)??{name:'선수 '+pad(room!.players.indexOf(p)+1),photo:undefined}
const host=()=>room?.host===socket.id
const canEdit=()=>host()||!!room?.allowEdits
const rule=()=>room?.top?'TOP '+room.top:'꼴찌'
const trackDetails=(key:TrackOption)=>key==='random'?'경기 시작 때마다 경기장을 무작위로 뽑아요.':courseEvents[key].map(k=>terrain[k].name).join(' · ')
function supporters(r:Room,p:Runner){
 const voters=(r.race?.voters??r.people).filter(m=>r.votes[m.id]?.includes(p.id))
 const names=voters.map(m=>`<bdi class="${m.id===socket.id?'mine':''}">${esc(m.nickname)}</bdi>`)
 return {count:voters.length,html:names.length?`<div class="supporters"><b>응원</b>${names.join('')}</div>`:''}
}
const utilities=()=>`<div class="tools">${room?.race?btn('members','접속자 목록',Users):''}${btn('help','게임 방법',CircleHelp)}${btn('music','배경음 크기',Music2)}${btn('effects','효과음 크기',AudioLines)}${btn('sound',muted?'전체 소리 켜기':'전체 소리 끄기',muted?VolumeX:Volume2)}${btn('full',document.fullscreenElement?'전체 화면 종료':'전체 화면',document.fullscreenElement?Minimize:Maximize)}</div>`
const volumeBox=document.createElement('div')
volumeBox.className='volume-box'
volumeBox.hidden=true
document.body.append(volumeBox)
function volumeMenu(channel:Channel,button:HTMLElement){
 if(!volumeBox.hidden&&volumeBox.dataset.channel===channel){volumeBox.hidden=true;return}
 const label=channel==='music'?'배경음':'효과음'
 volumeBox.dataset.channel=channel
 volumeBox.innerHTML=`<label><span>${label} 크기 <output>${getVolume(channel)}%</output></span><input type="range" min="0" max="100" value="${getVolume(channel)}" aria-label="${label} 크기"></label>`
 volumeBox.hidden=false
 const r=button.getBoundingClientRect()
 const w=volumeBox.offsetWidth,h=volumeBox.offsetHeight
 volumeBox.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left+(r.width-w)/2))+'px'
 volumeBox.style.top=(r.bottom+h+16<innerHeight?r.bottom+10:r.top-h-10)+'px'
 const slider=volumeBox.querySelector('input')!
 slider.oninput=()=>{
   setVolume(channel,slider.valueAsNumber)
   volumeBox.querySelector('output')!.value=slider.value+'%'
 }
 slider.onchange=()=>{if(channel==='effects')play('click')}
 slider.focus({preventScroll:true})
}
document.addEventListener('pointerdown',e=>{
 if(!(e.target as Element).closest('.volume-box,[data-act=music],[data-act=effects]'))volumeBox.hidden=true
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!volumeBox.hidden){
   volumeBox.hidden=true
   document.querySelector<HTMLElement>('[data-act='+volumeBox.dataset.channel+']')?.focus()
 }
})
window.addEventListener('resize',()=>volumeBox.hidden=true)
root.addEventListener('scroll',()=>volumeBox.hidden=true)
function tools(){if($('.tools'))$('.tools').outerHTML=utilities()}
const brand='<span class="brand"><i></i> RANDOM <em>DASH</em></span>'
function screen(name:Parameters<typeof audioScreen>[0],html:string){
 if(view!==name)volumeBox.hidden=true
 audioScreen(name)
 view=name;document.body.className=name;root.innerHTML=html
}
let nickname=''
try{nickname=sessionStorage.getItem('dash-nickname')||''}catch{}
function home(){
 engine?.select('coast')
 screen('home',`<header><div class="online"><i></i><span></span></div>${utilities()}</header>
 <section class="hero">
 <div class="logo" aria-label="Random Dash"><div>RANDOM</div><strong>DASH</strong></div>
 <div class="menu">
 <label class="nickname">${icon(UserRound)}닉네임<input id="nickname" maxlength="${nicknameLimit}" value="${esc(nickname)}" autocomplete="nickname" placeholder="비우면 자동 지정">${icon(Pencil)}</label>
 <button data-act="create" class="primary">${icon(Plus)}방 생성${icon(ArrowUpRight)}</button>
 <button data-act="join" class="secondary">${icon(LogIn)}방 참가${icon(ArrowUpRight)}</button>
 </div>
 </section>
 <footer><button data-act="help">${icon(CircleHelp)}게임 방법</button>
 <button data-act="view" class="track">${icon(Video)}<span>CAM 0${camera+1}</span><b></b> COASTAL CIRCUIT ${icon(ChevronRight)}</button></footer>`)
 const field=$<HTMLInputElement>('#nickname')
 field.oninput=()=>{
   nickname=field.value
   try{sessionStorage.setItem('dash-nickname',nickname)}catch{}
 }
 online()
}
function online(){
 if(!$('.online'))return
 $('.online').classList.toggle('off',!socket.connected)
 $('.online span').textContent=socket.connected?'ONLINE':'CONNECTING'
}
function members(r:Room){
 return `<div class="people"><h4>${icon(Users)} 접속 중 <em>${r.people.length}명</em></h4>
 <ul aria-label="접속자 목록">${r.people.map(m=>`<li class="${m.id===r.host?'owner':''}">
 ${m.id===r.host?icon(Crown):''}<bdi>${esc(m.nickname)}</bdi>${m.id===r.host?'<b>방장</b>':''}${m.id===socket.id?'<b>나</b>':''}</li>`).join('')}</ul></div>`
}
function refreshVotes(old:Room,r:Room,changed:Room['votes']){
 const affected=new Set<string>()
 for(const [id,picks] of Object.entries(changed)){
   for(const runner of old.votes[id]??[])affected.add(runner)
   for(const runner of picks)affected.add(runner)
 }
 const mine=r.votes[socket.id!]??[]
 $('.myHearts').lastChild!.textContent=` 내 하트 ${mine.length} / ${r.heartLimit}`
 for(const p of r.players){
   if(!affected.has(p.id))continue
   const button=$(`.heart[data-id="${p.id}"]`),card=button.closest('article')!
   const fans=supporters(r,p),picked=mine.includes(p.id)
   button.setAttribute('aria-label',`${profile(p).name} 응원 ${fans.count}표`)
   button.setAttribute('aria-pressed',String(picked))
   button.classList.toggle('picked',picked)
   button.lastChild!.textContent=' '+fans.count
   card.querySelector('.supporters')?.remove()
   if(fans.html)card.insertAdjacentHTML('beforeend',fans.html)
 }
}
function lobby(){
 const r=room!,mine=host(),editable=canEdit(),n=r.players.filter(p=>p.active).length
 engine?.select(r.track==='random'?'coast':r.track)
 const picks=r.votes[socket.id!]??[]
 const pos=$('.roster')?.scrollTop||0
 const memberPos=$('.people ul')?.scrollTop||0
 const cards=r.players.map((p,i)=>{
  const data=profile(p),picked=picks.includes(p.id),fans=supporters(r,p)
  return `<article style="--team:${p.color}" class="${p.active?'':'inactive'}">
   <div class="row">
   <button class="identity" ${editable?'data-act="edit"':'disabled'} data-id="${p.id}">
   <img alt="" src="${data.photo||face(i)}"><span><small>${pad(i+1)} · ${p.active?'출전':'대기'}</small><strong>${esc(data.name)}</strong></span>${editable?icon(Pencil):''}</button>
   <div class="actions">
    <button data-act="vote" data-id="${p.id}" title="응원 투표" aria-label="${esc(data.name)} 응원 ${fans.count}표" aria-pressed="${picked}" class="heart ${picked?'picked':''}" ${p.active?'':'disabled'}>${icon(Heart)} ${fans.count}</button>
    ${editable?`<button data-act="toggle" data-id="${p.id}" title="${p.active?'출전 제외':'출전 선택'}" class="check ${p.active?'on':''}">${icon(Check)}</button><button data-act="remove" data-id="${p.id}" aria-label="선수 삭제">${icon(Trash2)}</button>`:''}
   </div></div>${fans.html}</article>`
 }).join('')
 screen('lobby',`<header>${brand}${utilities()}</header><div class="lobbygrid">
 ${members(r)}
 <section class="panel players">
 <div class="row"><h2>경기장</h2>${mine?'':'<span class="trackHint">방장이 선택해요</span>'}</div>
 <div class="tracks" role="group" aria-label="경기장 선택">${(Object.keys(trackOptions) as TrackOption[]).map(key=>
   `<button data-act="track" data-id="${key}" title="${trackDetails(key)}" aria-pressed="${r.track===key}" ${mine?'':'disabled'}>
   <strong>${trackOptions[key]}</strong>${r.track===key?icon(Check):''}</button>`).join('')}</div>
 <div class="trackEvents" aria-live="polite">${icon(Zap)}${trackDetails(r.track)}</div>
 <div class="row"><h2>선수 명단 <em>${n} / 12</em></h2>${editable?`<button data-act="add" class="add" ${r.players.length>=12?'disabled':''}>${icon(Plus)} 선수 추가</button>`:''}</div>
 <div class="row rosterbar">
 ${mine?`<button data-act="allowEdits" role="switch" aria-checked="${r.allowEdits}" class="editSwitch"><i></i>참가자도 선수 편집</button>`:`<span>${editable?'참가자도 편집 가능':'방장만 편집 가능'}</span>`}
 <span class="myHearts">${icon(Heart)} 내 하트 ${picks.length} / ${r.heartLimit}</span></div>
 <div class="roster">${cards||'<p>등록된 선수가 없어요.</p>'}</div>
 <small>선수 이름과 사진은 이 방에서만 공유되며 서버에 저장되지 않아요.</small></section>
 <aside class="panel"><div class="row"><h2>대기실</h2><span class="tag">${mine?'방장':'참가자'}</span></div>
 <h4>방 코드</h4><button class="code" data-act="copy">${r.code}${icon(Copy)}</button>
 <h4>당첨 기준</h4>
 ${mine?`<div class="rules"><button class="${r.top?'sel':''}" data-act="top">상위 N명</button><button data-act="last" class="${r.top?'':'sel'}">꼴찌 1명</button></div>
 ${r.top?`<div class="stepper">${btn('minus','한 명 줄이기',ChevronLeft)} TOP ${r.top} ${btn('plus','한 명 늘리기',ChevronRight)}</div>`:''}`:`<h2>${rule()}</h2>`}
 <div class="row heartRule"><h4>인당 하트</h4><div class="stepper">
 ${mine?`<button class="icon" data-act="lessHearts" aria-label="하트 한 개 줄이기" ${r.heartLimit<=1?'disabled':''}>${icon(ChevronLeft)}</button>`:''}
 <span>${r.heartLimit}개</span>
 ${mine?`<button class="icon" data-act="moreHearts" aria-label="하트 한 개 늘리기" ${r.heartLimit>=n?'disabled':''}>${icon(ChevronRight)}</button>`:''}</div></div>
 <p>선수 한 명당 하트 하나로 응원해요.<br>응원한 닉네임은 모두에게 보여요.</p>
 <button class="primary start" data-act="start" ${!mine||n<2?'disabled':''}>${icon(Play)}${mine?n<2?'최소 2명 필요':'경기 시작':'시작 대기 중'}</button>
 <button class="leave" data-act="leave">${icon(LogOut)} 방 나가기</button></aside></div>`)
 $('.roster').scrollTop=pos
 $('.people ul').scrollTop=memberPos
}
function raceScreen(){
 const r=room!
 dialog.close()
 sim=simulate(r.race!.seed,r.players.filter(p=>p.active).length,r.track==='random'?r.race!.track:r.track)
 entrants=r.players.filter(p=>p.active).map(p=>({
   ...p,name:profile(p).name,photo:profile(p).photo||face(r.players.indexOf(p))
 }))
 engine?.begin(sim,entrants)
 watched=-1;lastCue='';lastHud=0
 screen('racing',`<div class="racebar"><span class="live">● LIVE</span>
 <div class="progress" style="--base:${100*initialGoal/extendedGoal}%;--gate:var(--base)">
 <div class="covered"></div><span class="extension"></span>
 ${entrants.map(p=>`<i style="background:${p.color}"></i>`).join('')}
 <span class="finishMark"><span id="gateDistance"></span><span class="checker"></span></span>
 </div><div class="remaining">남은 거리<b id="meters"></b></div></div>
 <button class="endRace" data-act="endRace" ${host()?'':'hidden'}>${icon(Flag)}경기 종료</button>
 <div class="ranking"><div class="heading"><span>${rule()}</span><b id="clock"></b></div><div id="order"></div></div>
 <div id="labels">${entrants.map(p=>`<span style="--team:${p.color}">${esc(p.name)}</span>`).join('')}</div>
 <div id="opening" hidden></div>
 <div id="event"></div><div id="count"></div><div id="glare" aria-hidden="true"></div>
 <footer><div class="spectate">${btn('prev','이전 선수',ChevronLeft)}<button data-act="auto" title="자동 중계로 전환"></button>${btn('next','다음 선수',ChevronRight)}</div>${utilities()}</footer>`)
 spectator(-1)
}
function spectator(id:number){
 watched=id;engine?.watch(id)
 $('[data-act=auto]').innerHTML=icon(Video)+(id<0?'자동 중계':esc(entrants[id].name)+' · 자동으로')
}
function openingHud(shot:NonNullable<Frame['opening']>){
 const overlay=$('#opening')
 overlay.hidden=false
 const key=shot.shot==='parade'?'lane'+shot.index:shot.shot
 if(overlay.dataset.shot!==key){
   overlay.dataset.shot=key
   const r=room!
   if(shot.shot==='title'){
     const creator=r.creator??r.people[0].nickname
     overlay.innerHTML=`<div class="cupTitle">
       ${brand}
       <h1 style="--letters:${Math.max(8,[...creator].length+5)}"><bdi>${esc(creator)}</bdi>의 <em>레이스</em></h1>
       <div class="cupInfo">${icon(Flag)} ${tracks[sim!.track]} <i></i> ${initialGoal} m <i></i> ${entrants.length}명 출전</div>
     </div>`
   }else if(shot.shot==='parade'){
     const runner=entrants[shot.index],fans=supporters(r,runner)
     overlay.innerHTML=`<div class="entryCard" style="--team:${runner.color}">
       <div class="entryLane">LANE <strong>${pad(shot.index+1)}</strong></div>
       <bdi>${esc(runner.name)}</bdi>
       <span>${icon(Heart)} ${fans.count}</span>
     </div>`
   }else overlay.replaceChildren()
 }
 if(shot.shot==='title'||shot.shot==='parade'){
   const u=shot.shot==='title'?shot.u:shot.progress
   const fade=shot.shot==='title'?Math.max(0,Math.min(1,u*8,(1-u)*8)):
     Math.max(0,Math.min(1,(.24-Math.abs(shot.cursor-shot.index))*8))
   overlay.style.setProperty('--show',String(fade))
 }
}
function hud(t:number,f:Frame){
 if(f.opening)return openingHud(f.opening)
 if(!$('#opening').hidden)$('#opening').hidden=true
 const s=sim!,lead=f.distances[f.ranks[0]]
 const ev=watched<0?f.spotlight:f.interaction?.target===watched?f.interaction:f.active.find(e=>e.who===watched)
 const hazard=watched<0?f.incident:s.hazards.find(h=>h.who===watched&&t>=h.at-1.4&&t<h.at+Math.max(1.5,terrain[h.kind].seconds))
 const count=t<0?(t<-3?'READY':String(Math.ceil(-t))):t<.85?'GO!':''
 if($('#count').textContent!==count)$('#count').textContent=count
 const reached=hazard&&t>=hazard.at
 const impact=t-bossImpact
 const bossCue=(impact<0?['solarCharge','octopus','ufo'] as const:['sun','ink','blast'] as const)[s.attack]
 const terrainCue=hazard&&!hazard.dodged?terrain[hazard.kind].sound:'jump'
 const cue=count||(f.boss?bossCue:ev?'skill'+ev.skill:reached?terrainCue!:'')
 if(s.attack===0){
   const intensity=Math.max(0,Math.min(1,(impact+.32)/.48,(.62-impact)/.46))
   $('#glare').style.opacity=String(intensity*(watched>=0&&s.targets.includes(watched)?.94:.72))
 }
 if(lastCue!==cue){
   lastCue=cue
   if(cue)play(count?count==='GO!'?'go':'count':f.boss?bossCue:ev?'boost':terrainCue!)
 }
 const track=$('.progress')
 const extended=f.gate>initialGoal
 track.classList.toggle('extended',extended)
 track.style.setProperty('--gate',100*f.gate/extendedGoal+'%')
 const distanceLabel=(extended?initialGoal+' → ':'')+Math.round(f.gate)+' m'
 if($('#gateDistance').textContent!==distanceLabel)$('#gateDistance').textContent=distanceLabel
 $('#meters').textContent=Math.max(0,Math.ceil(f.gate-lead))+' m'
 $('#clock').textContent=Math.max(0,Math.min(t,s.duration)).toFixed(1)+'s'
 $('.covered').style.width=Math.min(f.gate,lead)/extendedGoal*100+'%'
 const marks=document.querySelectorAll<HTMLElement>('.progress i')
 const labels=document.querySelectorAll<HTMLElement>('#labels span')
 const spots:{x:number,y:number}[]=[]
 f.ranks.forEach(i=>{
   marks[i].style.left=Math.min(f.gate,f.distances[i])/extendedGoal*100+'%'
   const pt=f.gateShot?null:engine?.point(i)
   const hide=!pt||pt.y<90||f.active.some(e=>e.who===i||e.target===i)||
    (Math.abs(pt.x-innerWidth/2)<innerWidth*.14&&Math.abs(pt.y-innerHeight/2)<innerHeight*.22)||
    spots.some(p=>Math.abs(p.x-pt.x)<110&&Math.abs(p.y-pt.y)<27)
   labels[i].hidden=hide
   if(!hide&&pt){spots.push(pt);labels[i].style.left=pt.x+'px';labels[i].style.top=pt.y+'px'}
 })
 if(performance.now()-lastHud<100)return
 lastHud=performance.now()
 running(entrants.length,engine?.footsteps(f)??[])
 const rankKey=f.ranks.join(',')+'-'+watched+'-'+s.finished.filter(v=>v<t).length
 if($('#order').dataset.key!==rankKey){
  $('#order').dataset.key=rankKey
  $('#order').innerHTML=f.ranks.map((i,j)=>`<button data-act="watch" data-id="${i}" class="${watched===i?'focused':''}"><b>${j+1}</b><i style="background:${entrants[i].color}"></i><span>${esc(entrants[i].name)}</span>${s.finished[i]<=t?icon(Flag):room!.votes[socket.id!]?.includes(entrants[i].id)?icon(Heart):''}</button>`).join('')
 }
 let note=''
 if(t<1.6&&room!.track==='random')note=`<b>${icon(Flag)} 랜덤 경기장</b> ${tracks[s.track]}`
 else if(f.gateShot)note=`<b>${icon(Flag)} 결승선 이동</b> ${initialGoal}m → ${extendedGoal}m <em>+80m</em>`
 else if(f.boss)note=`<b class="boss">${icon(Skull)} ${bossNames[s.attack]}</b> ${attacks[s.attack]}<div class="victims">${s.targets.map(i=>esc(entrants[i].name)).join(' · ')}</div>`
 else if(ev&&ev.target>=0)note=`<b>${icon(Zap)} ${skills[ev.skill]}</b> ${duelCaption(ev.skill,t-ev.start)}<div class="victims">${esc(entrants[ev.who].name)} → ${esc(entrants[ev.target].name)}</div>`
 else if(ev)note=`<b>${icon(Zap)} ${esc(entrants[ev.who].name)}</b> ${skills[ev.skill]} <em>${Math.ceil(skillTime-t+ev.start)}s</em>`
 else if(watched<0&&f.row){
   const {kind,lanes}=f.row,action=avoidAction(kind)
   const cleared=lanes.filter(h=>h.at<=t&&h.dodged).length
   const message=bonus(kind)?lanes.map(h=>esc(entrants[h.who].name)).join(' · '):
     reached?`${action} 성공 ${cleared} / ${entrants.length}`:`전 레인 ${action} 도전`
   note=`<b>${terrain[kind].name}</b> ${message}`
 }else if(hazard&&reached){
   const good=bonus(hazard.kind)||hazard.dodged
   note=`<b class="${good?'':'boss'}">${icon(good?Zap:Skull)} ${esc(entrants[hazard.who].name)}</b> ${terrain[hazard.kind].name} ${hazard.dodged?avoidAction(hazard.kind)+' 성공!':good?'가속!':'피격!'}`
 }
 if($('#event').innerHTML!==note)$('#event').innerHTML=note
}
function results(){
 const s=sim!,r=room!
 const winners=r.top?s.order.slice(0,r.top):s.order.slice(-1)
 const rows=s.order.map((i,j)=>{
   const p=entrants[i],fans=supporters(r,p)
   return `<div class="resultrow ${winners.includes(i)?'selected':''}"><div class="rankInfo"><b>${pad(j+1)}</b><img style="--team:${p.color}" src="${p.photo||face(i)}" alt=""><strong>${esc(p.name)}</strong>${winners.includes(i)?'<em>당첨</em>':''}<span>${icon(Heart)} ${fans.count}</span>${s.finished[i].toFixed(2)}s</div>${fans.html}</div>`
 }).join('')
 if(view!=='results')play('win')
 screen('results',`<section class="panel"><div class="row"><h2>${icon(Trophy)} 경기 결과</h2><span class="tag">${rule()}</span>${utilities()}</div><h1>${winners.map(i=>esc(entrants[i].name)).join(', ')} 당첨!</h1><div class="list">${rows}</div>
 <p>${host()?'현재 인원과 선수 명단 그대로 돌아가요. 하트는 다시 투표해요.':'방장이 대기실로 돌아가면 함께 이동해요.'}</p>
 <button class="primary rematch" data-act="rematch" ${host()?'':'disabled'}>${icon(Users)} ${host()?'대기실로 돌아가기':'방장 대기 중'}</button>
 <div class="row resultActions"><button data-act="leave" class="leave">${icon(LogOut)} 방 나가기</button>
 ${host()?`<button class="leave" data-act="reset">${icon(RotateCcw)} 명단 초기화 후 새 경기</button>`:''}</div></section>`)
}
function modal(title:string,html:string){
 dialog.innerHTML=`<div class="row"><h2>${title}</h2>${btn('close','닫기',X)}</div>`+html
 dialog.showModal()
}
dialog.onclose=()=>{if(!dialog.open)dialog.replaceChildren()}
function edit(p?:Runner){
 const i=p?room!.players.indexOf(p):room!.players.length
 const current=p?profile(p):undefined
 let photo=current?.photo
 modal(p?'선수 수정':'선수 추가',`<form>
 <label class="upload"><img alt="" src="${photo||face(i)}"><span>${icon(ImagePlus)} 사진 선택</span>
 <input type="file" accept="image/png,image/jpeg,image/webp" hidden></label>
 <button type="button" data-reset>기본 얼굴로 변경</button>
 <label>선수 이름<input type="text" maxlength="16" required placeholder="이름을 입력하세요" value="${esc(current?.name||'')}" autocomplete="off"></label>
 <p>이름과 사진은 현재 방의 모든 사람에게 보여요.</p>
 <button class="primary" type="submit">저장</button></form>`)
 const input=$<HTMLInputElement>('dialog input[type=text]'),file=$<HTMLInputElement>('dialog input[type=file]')
 const save=$<HTMLButtonElement>('dialog button[type=submit]'),preview=$<HTMLImageElement>('dialog img')
 input.select()
 file.onchange=async()=>{
   const f=file.files?.[0];if(!f)return
   save.disabled=true
   try{
     if(f.size>15e6)throw Error()
     const img=await createImageBitmap(f)
     const a=document.createElement('canvas');a.width=a.height=256
     const side=Math.min(img.width,img.height)
     a.getContext('2d')!.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,256,256)
     img.close()
     photo=preview.src=a.toDataURL('image/jpeg',.78)
   }catch{toast('15MB 이하의 JPG, PNG, WebP 사진을 선택해 주세요.')}
   save.disabled=false
 }
 $('[data-reset]').onclick=()=>{photo=undefined;preview.src=face(i);file.value=''}
 $('dialog form').onsubmit=e=>{
   e.preventDefault()
   if(!input.value.trim()||save.disabled)return
   socket.emit('change','profile',p?.id||'',{name:input.value.trim(),photo},p?.rev||0)
   dialog.close()
 }
}
function clearRoom(){
 sim=null;engine?.clean();profiles.clear();entrants=[];room=null;dialog.close();home()
}
document.addEventListener('fullscreenchange',tools)
document.addEventListener('click',async e=>{
 const el=(e.target as HTMLElement).closest<HTMLElement>('[data-act]')
 if(!el)return
 const act=el.dataset.act!,id=el.dataset.id||''
 if(act==='music'||act==='effects')return volumeMenu(act,el)
 volumeBox.hidden=true
 if(act!=='sound')play(['create','start','reset','rematch'].includes(act)?'confirm':['close','leave'].includes(act)?'back':act==='vote'?'vote':'click')
 if(act==='close')return dialog.close()
 if(act==='full'){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('이 브라우저는 전체 화면을 지원하지 않아요.')}
 }else if(act==='sound'){toggleSound();tools()}
 else if(act==='view'){
   camera=engine?.view()||0;$('.track span').textContent='CAM 0'+(camera+1)
 }else if(act==='endRace'&&room?.race&&host()){
   modal('경기를 종료할까요?',`<p>방에 있는 모두에게 적용돼요. 창을 닫으면 경기가 계속됩니다.</p>
   <div class="endChoices">
   <button data-act="finish" class="primary">${icon(Trophy)} 최종 결과 바로 보기</button>
   <button data-act="cancel" class="secondary">${icon(RotateCcw)} 경기 취소 후 대기실로</button>
   </div><p>최종 결과는 끝까지 달렸을 때의 순위예요. 취소하면 선수와 현재 참여자의 투표를 유지해요.</p>`)
 }else if(act==='members'&&room)modal('접속자 목록',members(room))
 else if(act==='help')modal('게임 방법',`<ol><li>닉네임을 정하고 방을 만들거나 6자리 코드로 참가하세요. 비워 두면 게스트 이름이 붙어요.</li>
 <li>방장이 참가자 편집을 허용하면 함께 선수를 추가·삭제하고 이름, 사진, 출전 여부를 바꿀 수 있어요. 2~12명이 출전합니다.</li>
 <li>방장이 정한 하트 수만큼 서로 다른 선수를 응원하세요. 다시 누르면 취소돼요. 한도가 줄면 최근에 준 하트부터 남아요. 응원은 결과에 영향을 주지 않아요.</li>
 <li>방장이 경기장 5개 중 하나를 고르거나 랜덤으로 설정할 수 있어요. 랜덤은 매 경기 시작 때 다시 뽑아요. 장애물은 선수마다 50% 확률로 피하고, 가속 발판·간헐천·덩굴은 일부 레인에서 속도를 높여 줘요.</li>
 <li>경기마다 보스 한 명이 등장합니다. 문어는 먹물로 감속시키고 우주선은 뒤로 날려요. 태양은 태양권으로 시야를 가려 감속시키고 결승선을 80m 미룹니다.</li>
 <li>선두가 약 70%를 달리면 무작위로 뽑힌 1명이 15초짜리 필살기를 써요. 나머지 선수도 각자 25% 확률로 발동해요. 순위표에서 선수를 누르면 집중 관전할 수 있어요.</li>
 <li>공격형 필살기는 한 경기에 최대 한 번 등장해요. 자석으로 선두를 끌어당기거나, 앞사람 등을 밟고 뛰어넘거나, 상대에게 낙하산과 반송 상자를 보낼 수 있어요. <a style="color:var(--lime)" href="/duels.html" target="_blank" rel="noopener">필살기 미리보기</a></li>
 <li>결과 화면에서 방장이 ‘대기실로 돌아가기’를 누르면 같은 선수로 다시 투표할 수 있어요. 결과 화면에 3분간 머무르면 명단이 초기화됩니다.</li></ol><button class="primary" data-act="close">확인</button>`)
 else if(act==='create'||act==='join'){
   if(!socket.connected)return toast('서버에 연결 중입니다. 잠시 후 다시 시도해 주세요.')
   const name=$<HTMLInputElement>('#nickname').value.trim()
   if(act==='create')socket.emit('enter','',name)
   else{
     modal('방 참가',`<form><label>방 코드<input type="text" maxlength="6" minlength="6" required autocomplete="off" class="joincode" placeholder="ABC123"></label><p class="error"></p><button class="primary">참가하기 ${icon(LogIn)}</button></form>`)
     const code=$<HTMLInputElement>('.joincode')
     code.focus()
     code.oninput=()=>code.value=code.value.toUpperCase().replace(/[^A-Z0-9]/g,'')
     $('dialog form').onsubmit=e=>{e.preventDefault();socket.emit('enter',code.value.toUpperCase(),name)}
   }
 }else if(room){
   const change=(op:string,value?:number|boolean)=>socket.emit('change',op,id,value)
   if((act==='finish'||act==='cancel'||act==='rematch')&&host()&&room.race){
     change(act,room.race.start)
     dialog.close()
     return
   }
   if(act==='leave'){socket.emit('leave');return clearRoom()}
   if(act==='track'&&host()&&id!==room.track)socket.emit('change','track','',id)
   if(act==='allowEdits'&&host())change('allowEdits',!room.allowEdits)
   if((act==='lessHearts'||act==='moreHearts')&&host())change('heartLimit',room.heartLimit+(act==='lessHearts'?-1:1))
   if((act==='edit'||act==='add')&&canEdit())edit(room.players.find(p=>p.id===id))
   if(act==='copy'){
     try{await navigator.clipboard.writeText(room.code);toast('방 코드를 복사했어요.')}catch{toast('방 코드  '+room.code)}
   }
   if(['remove','vote','toggle','start','reset'].includes(act))change(act)
   if(['plus','minus','top','last'].includes(act))change('top',act==='last'?0:act==='top'?room.top||1:Math.max(1,room.top+(act==='plus'?1:-1)))
   if(act==='auto')spectator(-1)
   if(act==='watch')spectator(Number(id))
   if(act==='prev'||act==='next')spectator(((watched<0&&act==='prev'?0:watched)+(act==='prev'?-1:1)+entrants.length)%entrants.length)
 }
})
function syncClock(){
 const start=Date.now()
 socket.emit('clock',(time:number)=>offset=time-(Date.now()+start)/2)
}
socket.on('connect',()=>{online();syncClock()})
socket.on('disconnect',()=>{
 if(room){clearRoom();toast('연결이 끊겼어요. 코드로 다시 참가해 주세요.')}
 online()
})
socket.on('notice',msg=>{
 if(dialog.open&&$('.error'))$('.error').textContent=msg
 else toast(msg)
})
socket.on('profile',(id:string,_rev:number,p:Profile)=>{
 profiles.set(id,p)
 if(room?.players.some(r=>r.id===id)){
   if(view==='lobby')lobby()
   else if(view==='racing')raceScreen()
 }
})
socket.on('sync',(to:string)=>{
 if(host())room?.players.forEach(p=>{
   if(profiles.has(p.id))socket.emit('sync',to,p.id,p.rev,profiles.get(p.id))
 })
})
socket.on('room',updateRoom)
socket.on('patch',(code:string,patch:RoomPatch)=>{
 if(!room||room.code!==code)return
 const next=applyPatch(room,patch)
 if(view==='lobby'&&patch.votes&&Object.keys(patch).length===1){
   refreshVotes(room,next,patch.votes)
   room=next
 }else updateRoom(next)
})
function updateRoom(r:Room){
 const old=room
 room=r
 if(!old){dialog.close();syncClock()}
 if(dialog.open&&$('dialog .people'))$('dialog .people').outerHTML=members(r)
 if(!canEdit()&&dialog.open&&$('dialog .upload')){
   dialog.close()
   toast('방장이 선수 편집을 껐어요.')
 }
 if(old&&!r.race&&r.heartLimit<old.heartLimit&&(old.votes[socket.id!]?.length??0)>r.heartLimit)
   toast('하트 한도가 줄어 최근에 준 하트부터 남겼어요.')
 for(const key of profiles.keys())if(!r.players.some(p=>p.id===key))profiles.delete(key)
 if(!r.race){
   if(sim){
     if(view==='racing'&&old?.race&&Date.now()+offset<old.race.end)toast('방장이 경기를 취소해 대기실로 돌아왔어요.')
     sim=null;entrants=[];engine?.clean();dialog.close()
   }
   lobby()
 }else if(!sim)raceScreen()
 else if(view==='results')results()
 else $('.endRace').hidden=!host()
}
function loop(ms:number){
 requestAnimationFrame(loop)
 if(room?.race&&sim){
   const t=(Date.now()+offset-room.race.start)/1000
   if(Date.now()+offset>=room.race.end){
     if(view!=='results'){dialog.close();results()}
     return
   }
   const frame=sim.frame(t)
   engine?.render(ms/1000,t,frame);hud(t,frame)
 }else engine?.render(ms/1000,0)
}
home()
requestAnimationFrame(loop)
