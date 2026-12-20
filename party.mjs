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
    if(controller===active){loading=false;render()}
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
      <small>${r.station} ${r.exit}번 출구 · 도보 ${r.range?"1~":""}${r.walk}분</small>
      <h2>${r.brand} ${r.name}</h2>
      <p>최대 ${r.max}명 · ${r.tags}</p>
      <div class="bill">
        <strong>${s?s.time:"시간 및 요금 "+(loading?"조회 중":"확인 필요")}</strong>
        ${s&&s.base!=null&&total!=null?`<p>기본 ${s.included}명까지 <b>${won(s.base)}</b></p>
        <p>${r.max>s.included?`추가 1인 ${won(s.extra)} × ${extra}명 <b>${won(s.extra*extra)}</b>`:"추가 인원 불가"}</p>`:s&&total==null?"<p>요금을 산정할 수 없습니다.</p>":""}
      </div>
      <div class="total">${guests.value}명 예상 총액 <strong>${total!=null?won(total):s&&r.max>=Number(guests.value)?"요금 확인 필요":r.state}</strong></div>
      <a class="link" target="_blank" rel="noreferrer" href="${r.url}">업체 예약 페이지 ↗</a>
    </div></article>`;
}
function render(){
  const all=rooms.map(quote);
  const visible=all.filter(r=>(!el("station").value||r.station===el("station").value)&&
    r.walk<=Number(el("walk").value)&&(!el("available").checked||r.ok));
  if(el("sort").value==="price")visible.sort((a,b)=>(a.total??Infinity)-(b.total??Infinity));
  else visible.sort((a,b)=>a.walk-b.walk);
  el("count").textContent=visible.length+"곳";
  const unknown=all.filter(r=>!r.s).length;
  el("status").textContent=loading?"업체별 빈 시간을 조회하고 있어요…":!date.validity.valid?"이용 날짜를 확인해 주세요.":
    (data?data.checked+" 조회 · "+date.value+" 기준 ":"")+(unknown?unknown+"곳은 조회할 수 없어요. 다시 조회해 주세요.":"");
  el("cards").innerHTML=visible.map(card).join("")||(loading?"":"<p>조건에 맞는 장소가 없습니다. 날짜나 필터를 바꿔 보세요.</p>");
}
for(const id of ["guests","station","walk","available","sort"]) el(id).onchange=render;
date.onchange=el("period").onchange=el("refresh").onclick=load;
window.addEventListener("DOMContentLoaded",()=>window.lucide?.createIcons());
load();
