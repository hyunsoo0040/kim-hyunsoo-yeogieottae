import {rooms,kst,shift} from "./rooms.mjs";
const el=id=>document.getElementById(id);
const won=n=>n.toLocaleString("ko-KR")+"원";
const date=el("date"), guests=el("guests");
date.min=kst().slice(0,10);
date.max=shift(date.min,60);
date.value=shift(date.min,1);
for(let n=1;n<=30;n++) guests.add(new Option(n+"명",n,false,n===5));
let data,loading,controller;
async function load(){
  controller?.abort();
  data=null;
  loading=false;
  if(!date.value||!date.validity.valid){render();date.reportValidity();return}
  const active=controller=new AbortController();
  loading=true;
  render();
  const timeout=setTimeout(()=>active.abort(),14000);
  try{
    const res=await fetch("/.netlify/functions/availability?date="+date.value+"&period="+el("period").value,{signal:active.signal});
    if(!res.ok)throw Error();
    const result=await res.json();
    if(controller===active)data=result;
  }catch{
    // Leave unknown availability distinct from an occupied room.
  }finally{
    clearTimeout(timeout);
    if(controller===active){loading=false;render(true)}
  }
}
function quote(r){
  const s=data?.slots?.[r.id],n=Number(guests.value);
  const past=s&&date.value+"T"+s.time.slice(0,5)<=kst().slice(0,16);
  const fits=n<=r.max;
  const extra=s?Math.max(0,n-s.included):0;
  const total=fits&&s?.base!=null?s.base+extra*s.extra:null;
  const state=!fits?"인원 초과":loading?"조회 중":!s?"확인 필요":past?"시작 시간 지남":
    !s.free?"예약 불가":!r.slug&&n<s.included?"빈 시간 · 최소 "+s.included+"명 예약":"예약 가능";
  return {...r,s,extra,total,state,ok:state==="예약 가능"};
}
function card(r){
  const {s,total,extra}=r;
  return `<article>
    <div class="photo"><img src="${r.photo}" alt="${r.name} 내부"><b class="${r.ok?"yes":""}">${r.state}</b></div>
    <div class="body">
      <small>${escape(r.district)} · ${r.station} ${r.exit}번 출구 · 도보 ${r.range?"1~":""}${r.walk}분</small>
      <h2>${r.brand} ${r.name}</h2>
      <p>직선 ${r.meters??"–"}m · 최대 ${r.max}명 · ${r.tags}</p>
      <div class="bill">
        <strong>${s?s.time:"시간 및 요금 "+(loading?"조회 중":"확인 필요")}</strong>
        ${s&&s.base!=null&&total!=null?`<p>기본 ${s.included}명까지 <b>${won(s.base)}</b></p>
        <p>${r.max>s.included?`추가 1인 ${won(s.extra)} × ${extra}명 <b>${won(s.extra*extra)}</b>`:"추가 인원 불가"}</p>`:s&&total==null?"<p>요금을 산정할 수 없습니다.</p>":""}
      </div>
      <div class="total">${guests.value}명 예상 총액 <strong>${total!=null?won(total):s&&r.max>=Number(guests.value)?"요금 확인 필요":r.state}</strong></div>
      <a class="link" target="_blank" rel="noreferrer" href="${r.url}">업체 예약 페이지 ↗</a>
    </div></article>`;
}
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize=value=>value.toLowerCase().replace(/\s+/g,"");
const sourceIds={yn:"55750",hd:"43667",yt:"72605",healing:"37796",screen:"37796",cozy:"37796"};
const pageSize=24;
let limit=pageSize, candidates=[], results=[];
function candidateCard(r){
  const thumb="https://formeqly4682.edge.naverncp.com"+r.image+"?type=w&w=320&quality=90&autorotate=true";
  const rate=n=>n>0?won(n)+"~":"미등록";
  return `<article>
    <div class="photo"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${escape(thumb)}" alt="${escape(r.name)}"><b>${r.max<Number(guests.value)?"인원 초과":"예약 확인 필요"}</b></div>
    <div class="body">
      <small>${escape(r.district)} ${escape(r.area)} · ${escape(r.station)} 직선 ${r.meters}m</small>
      <h2>${escape(r.name)}</h2>
      <p>최대 ${r.max}명</p><p class="tags">${escape(r.tags)}</p>
      <div class="bill"><strong>등록 최저가</strong>
        <p>시간당 <b>${rate(r.hourly)}</b></p>
        <p>패키지 <b>${rate(r.package)}</b></p>
      </div>
      <p>선택 날짜의 빈 시간과 인원별 요금은 미연동</p>
      <a class="link" rel="noreferrer" target="_blank" href="https://www.spacecloud.kr/space/${r.id}">스페이스클라우드에서 보기 ↗</a>
    </div></article>`;
}
el("cards").addEventListener("error",e=>{
  if(e.target instanceof HTMLImageElement&&!e.target.dataset.fallback){
    e.target.dataset.fallback="true";
    e.target.src="./assets/unavailable.svg";
  }
},true);

function stations(){
  const select=el("station"),last=select.value;
  const matches=[...rooms,...candidates].filter(r=>!el("district").value||r.district===el("district").value);
  select.replaceChildren(new Option("모든 역",""));
  for(const station of [...new Set(matches.map(r=>r.station))].sort((a,b)=>a.localeCompare(b,"ko"))){
    select.add(new Option(station,station,false,last===station));
  }
}
async function catalog(){
  el("catalog").textContent="서울 전역의 후보를 불러오는 중입니다…";
  try{
    const res=await fetch("./seoul.json",{signal:window.AbortSignal?.timeout?.(15000)});
    if(!res.ok)throw Error();
    const {listings,date:updated}=await res.json();
    const linkedIds=new Set(Object.values(sourceIds));
    candidates=listings.filter(r=>!linkedIds.has(r.id));
    for(const room of rooms){
      const match=listings.find(r=>r.id===sourceIds[room.id]);
      if(match)Object.assign(room,{district:match.district,area:match.area,meters:match.meters,aliases:match.name+" "+match.tags});
    }
    for(const r of [...rooms,...candidates]){
      r.search=normalize(["서울","파티룸",r.brand,r.name,r.tags,r.district,r.area,r.station,r.aliases].join(" "));
    }
    for(const district of [...new Set(listings.map(r=>r.district))].sort((a,b)=>a.localeCompare(b,"ko"))){
      el("district").add(new Option(district));
    }
    stations();
    el("catalog").textContent=`스페이스클라우드 ‘서울 파티룸’ 검색 ${listings.length.toLocaleString("ko-KR")}건 기준 · ${updated} 수집 · 예약 연동 ${rooms.length}곳`;
    render();
  }catch{
    el("catalog").innerHTML='서울 전체 목록을 불러오지 못했습니다. <button>다시 시도</button>';
    el("catalog").querySelector("button").onclick=catalog;
  }
}
function append(start){
  el("cards").insertAdjacentHTML("beforeend",results.slice(start,limit).map(r=>r.brand?card(r):candidateCard(r)).join(""));
  el("more").hidden=results.length<=limit;
  el("more").textContent=`더 보기  ·  ${limit} / ${results.length}곳`;
}
function render(preserveLimit=false){
  const live=rooms.map(quote);
  const district=el("district").value,station=el("station").value,dist=Number(el("walk").value);
  const terms=el("query").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  results=[...live,...candidates].filter(r=>
    (!district||r.district===district)&&(!station||r.station===station)&&
    (!dist||(dist<10?r.walk<=dist:r.meters<=dist))&&
    (!el("linked").checked||r.brand)&&(!el("available").checked||r.ok)&&
    terms.every(t=>r.search?.includes(t)));
  const key={walk:"meters",price:"total",hourly:"hourly",package:"package"}[el("sort").value];
  results.sort((a,b)=>(a[key]??Infinity)-(b[key]??Infinity)||(a.meters??Infinity)-(b.meters??Infinity));
  el("count").textContent=results.length.toLocaleString("ko-KR")+"곳";
  const unknown=live.filter(r=>!r.s).length;
  el("status").textContent=loading?"연동 공간의 빈 시간을 조회하고 있어요…":!date.validity.valid?"이용 날짜를 확인해 주세요.":
    (data?data.checked+" 조회 · "+date.value+" 기준 ":"")+(unknown?unknown+"곳은 조회할 수 없어요. 다시 조회해 주세요.":"");
  el("cards").replaceChildren();
  if(preserveLimit!==true)limit=pageSize;
  append(0);
  if(!results.length&&!loading)el("cards").textContent="조건에 맞는 후보가 없습니다. 필터를 바꿔 보세요.";
}
el("more").onclick=()=>{limit+=pageSize;append(limit-pageSize)};
for(const id of ["guests","station","walk","available","linked","sort"])el(id).onchange=render;
el("district").onchange=()=>{stations();render()};
el("query").oninput=render;
el("reset").onclick=()=>{
  for(const id of ["district","station","walk","sort","period"]) el(id).selectedIndex=0;
  el("available").checked=el("linked").checked=false;
  el("query").value="";
  guests.value="5";
  date.value=shift(kst().slice(0,10),1);
  stations();load();
};
date.onchange=el("period").onchange=el("refresh").onclick=load;
window.addEventListener("DOMContentLoaded",()=>window.lucide?.createIcons());
catalog();load();
