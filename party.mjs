import {meetingTools,split} from "./tools.mjs";
import {rooms,kst,shift} from "./rooms.mjs";
const el=id=>document.getElementById(id);
const won=n=>n.toLocaleString("ko-KR")+"원";
const date=el("date"), guests=el("guests");
date.min=kst().slice(0,10);
date.max=shift(date.min,60);
date.value=shift(date.min,1);
for(let n=1;n<=100;n++) guests.add(new Option(n+"명",n,false,n===5));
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

const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalize=value=>value.toLowerCase().replace(/\s+/g,"");
const sourceIds={yn:"55750",hd:"43667",yt:"72605",healing:"37796",screen:"37796",cozy:"37796"};
const pageSize=24;
let limit=pageSize, candidates=[], results=[], ready=false, favoritesOnly=false;
const features={"노래방":/노래방|노래기기/,"루프탑":/루프탑|옥상/,"바비큐":/바베큐|바비큐|bbq/,"보드게임":/보드게임/,"빔프로젝터":/빔프|빔프로젝터|스크린/,"생일파티":/생일/,"브라이덜샤워":/브라이덜|브라이드/,"게임":/게임|플스|ps5|스위치/};
const icons=()=>window.lucide?.createIcons();
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const store=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const favorites=new Set([read("party-saved",[])].flat().filter(x=>typeof x==="string"));
const defaults={walk:"",budget:"",linked:false,verified:false,remember:false,features:[]};
let filters={...defaults};
const presets=["district","station","period","guests","sort","capacity","available","bookable"];
function save(){
  const fields=Object.fromEntries(presets.map(id=>[id,el(id).type==="checkbox"?el(id).checked:el(id).value]));
  store("party-preferences",filters.remember?{filters,fields}:null);
}
function restore(){
  const prefs=read("party-preferences",null);
  if(!prefs?.filters?.remember||!Array.isArray(prefs.filters.features))return;
  filters={...defaults,...prefs.filters,features:prefs.filters.features.filter(f=>Object.hasOwn(features,f))};
  for(const id of presets){
    const field=el(id),value=prefs.fields?.[id];
    if(field.type==="checkbox")field.checked=value===true;
    else if([...field.options].some(o=>o.value===value))field.value=value;
    if(id==="district")stations();
  }
}
let mapChoice=null;
let geo={stations:{},points:{}},origins=[];
const themes={생일파티:/생일|파티용품/,회식:/회식|워크샵|회식장소|단체모임|바베큐|바비큐/,엠티:/엠티|mt|단체|올나잇/,게임:/게임|스위치|플스|보드게임/,브라이덜샤워:/브라이덜|브라이드/};
const titleOf=r=>r.nv?r.nv.name+(r.brand&&!r.slug?" · "+r.name:""):[r.brand,r.name].filter(Boolean).join(" ");
function mapUrl(r){
  return r.nv?"https://map.naver.com/p/entry/place/"+r.nv.place:"https://map.naver.com/p/search/"+encodeURIComponent([r.district,r.area,titleOf(r)].join(" "));
}
function descriptor(r){
  const rate=r.total||r.hourly||r.package;
  const unit=r.total?"예상 총액":r.hourly?"시간당 최저":"패키지 최저";
  return {id:r.id,name:titleOf(r),point:r.point,distance:r.station+" 직선 "+r.meters+"m",
    size:r.max?"최대 "+r.max+"명":"",tags:r.tags,status:r.state||"예약 미연동",
    cost:rate?won(rate)+" "+unit:"",split:rate?split(rate,guests.value)+" · "+unit:"",
    url:r.nv?.booking||r.url||mapUrl(r)};
}
function focusVenue(id){
  mapChoice=id;
  render(true);
  el("cards").scrollIntoView({block:"start"});
}
const meeting=meetingTools("party",()=>[...rooms.map(quote),...candidates].map(descriptor),id=>favorites.has(id),focusVenue);
el("mapView").onclick=()=>meeting.mapView(results.map(descriptor));
el("occasion").onchange=()=>{el("sort").value="naver";render()};
el("midpoint").onclick=()=>{
  el("originList").innerHTML=Array.from({length:6},(_,i)=>`<input aria-label="출발역 ${i+1}" list="rail" placeholder="출발역 ${i+1}${i>=2?" (선택)":""}" value="${escape(origins[i])}" ${i<2?"required":""}>`).join("");
  el("originError").textContent="";el("midDialog").showModal();
};
el("cancelMid").onclick=()=>el("midDialog").close();
el("clearMid").onclick=()=>{origins=[];el("midDialog").close();render()};
el("origins").onsubmit=e=>{
  e.preventDefault();
  const names=[...el("originList").children].map(i=>i.value.trim()).filter(Boolean).map(n=>n.endsWith("역")?n:n+"역");
  if(names.length<2||names.some(n=>!Object.hasOwn(geo.stations,n))){
    el("originError").textContent="목록에서 출발역을 두 곳 이상 선택하세요.";return;
  }
  origins=names;el("sort").value="naver";el("midDialog").close();render();
};
function farthest(r){
  if(!r.point)return Infinity;
  return Math.max(...origins.map(name=>{
    const [y,x]=geo.stations[name];return Math.hypot((y-r.point[0])*111.2,(x-r.point[1])*88.2);
  }));
}
function info(r){
  if(r.brand){
    const {s,total,extra}=r;
    return `<div class="bill"><p>${s?escape(s.time):r.state}</p>
      ${total!=null?`<p>기본 ${s.included}인 ${won(s.base)} · ${s.extra?"추가 1인 "+won(s.extra)+" × "+extra+"명":"추가 불가"}</p><strong>${won(total)}</strong> <span>${guests.value}명 예상 총액</span><p>1인 약 ${split(total,guests.value)}</p>`:`<strong>${r.state}</strong>`}</div>`;
  }
  return `<div class="bill">${r.hourly||r.package?`
    <strong>${won(r.hourly||r.package)}~</strong> <span>${r.hourly?"시간당":"패키지"} 참고가</span>
    <p>1인 약 ${split(r.hourly||r.package,guests.value)} · ${r.hourly?"시간당":"패키지"} 단순 분할</p><p class="rateSource">스페이스클라우드 최저가 · 날짜 미반영</p>
    ${r.hourly&&r.package?`<p>패키지 ${won(r.package)}~</p>`:""}`:
    `<strong>요금 확인 필요</strong><p>${r.nv?.booking?"네이버 예약에서 날짜별 요금 확인":"업체에 이용 요금 문의"}</p>`}</div>`;
}
function card(r){
  const nv=r.nv;
  const title=titleOf(r);
  const map=mapUrl(r);
  const photo=r.photo||(nv?.photo?"https://search.pstatic.net/common/?autoRotate=true&type=w560_sharpen&src="+encodeURIComponent(nv.photo):
    r.image?"https://formeqly4682.edge.naverncp.com"+r.image+"?type=w&w=320&quality=90&autorotate=true":"./assets/unavailable.svg");
  const state=r.brand?r.state:r.max<Number(guests.value)&&r.max?"인원 초과":nv?"네이버 플레이스":"장소명 미확인";
  const tags=[...Object.keys(features).filter(k=>features[k].test(r.search||""))].slice(0,2);
  return `<article>
    <div class="photo"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${escape(photo)}" alt="${escape(title)}">
      <span class="badge ${r.ok?"yes":""}">${state}</span>
      <button class="heart" data-fav="${r.id}" aria-label="${escape(title)} 찜" aria-pressed="${favorites.has(r.id)}"><i data-lucide="heart"></i></button>
    </div>
    <div class="body">
      <div class="location">${escape(r.district)} · ${escape(r.station)} 직선 ${r.meters??"–"}m${r.walk?" · 도보 "+(r.range?"1~":"")+r.walk+"분":""}</div>
      ${origins.length&&r.point?`<p class="midLabel">가장 먼 출발역에서 직선 ${r.farthest.toFixed(1)}km</p>`:""}
      <h3><a href="${map}" target="_blank" rel="noreferrer">${escape(title)}</a></h3>
      <p class="address">${escape(nv?.address||r.area)}</p>
      <div class="tags">${r.max?`<span>최대 ${r.max}명</span>`:""}${tags.map(t=>`<span>${t}</span>`).join("")}</div>
      ${info(r)}
      <div class="actions">
        ${nv?.booking?`<a class="reserve" href="${escape(nv.booking)}" target="_blank" rel="noreferrer"><b>N</b> 네이버 예약 <i data-lucide="arrow-up-right"></i></a>`:""}
        <a class="map" href="${map}" target="_blank" rel="noreferrer" aria-label="네이버 지도에서 찾기"><i data-lucide="map-pin"></i>${nv?.booking?"":nv?"네이버 플레이스 보기":"네이버 지도에서 찾기"}</a>
      </div>
      ${r.brand?`<a class="official" target="_blank" rel="noreferrer" href="${r.url}">업체 공식 예약 ↗</a>`:""}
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

async function getJSON(file){
  const res=await fetch(file,{signal:window.AbortSignal?.timeout?.(15000)});
  if(!res.ok)throw Error();
  return res.json();
}
async function catalog(){
  try{
    const [{listings},places]=await Promise.all([getJSON("./seoul.json"),getJSON("./naver.json")]);
    geo=await getJSON("./geo.json").catch(()=>({points:{},stations:{}}));
    el("rail").innerHTML=Object.keys(geo.stations).sort((a,b)=>a.localeCompare(b,"ko")).map(n=>`<option value="${escape(n)}"></option>`).join("");
    const ids=new Set(listings.map(r=>r.id));
    const byId=new Map(places.filter(n=>n.source).map(n=>[n.source,n]));
    const linkedIds=new Set(Object.values(sourceIds));
    for(const r of listings){
      r.nv=byId.get(r.id);
      if(r.nv)Object.assign(r,{area:r.nv.area,station:r.nv.station,meters:r.nv.meters});
    }
    candidates=listings.filter(r=>!linkedIds.has(r.id));
    for(const nv of places){
      if(!ids.has(nv.source))candidates.push({id:"n"+nv.place,nv,name:nv.name,district:nv.district,area:nv.area,meters:nv.meters,station:nv.station});
    }
    for(const room of rooms){
      const match=listings.find(r=>r.id===sourceIds[room.id]);
      if(match)Object.assign(room,{nv:match.nv,district:match.district,area:match.area,meters:match.meters,aliases:match.name+" "+match.tags});
    }
    for(const r of [...rooms,...candidates]){
      r.point=geo.points[sourceIds[r.id]||r.id];
      r.search=normalize(["서울","파티룸",r.brand,r.name,r.nv?.name,r.nv?.address,r.tags,r.district,r.area,r.station,r.aliases].join(" "));
    }
    for(const district of [...new Set(listings.map(r=>r.district))].sort((a,b)=>a.localeCompare(b,"ko"))){
      el("district").add(new Option(district));
    }
    stations();restore();ready=true;
    load();meeting.init();
  }catch{
    el("count").textContent="목록을 불러오지 못했어요";
    el("catalog").innerHTML='<button>다시 시도</button>';
    el("catalog").querySelector("button").onclick=()=>location.reload();
  }
}
function append(start){
  el("cards").insertAdjacentHTML("beforeend",results.slice(start,limit).map(card).join(""));
  el("more").hidden=results.length<=limit;
  el("more").textContent=`더 보기  ·  ${limit} / ${results.length}곳`;
  icons();
}
function render(preserveLimit=false){
  if(!ready)return;
  if(preserveLimit!==true)mapChoice=null;
  const live=rooms.map(quote);
  const district=el("district").value,station=el("station").value,dist=Number(filters.walk);
  const terms=el("query").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const scope=[...live,...candidates].filter(r=>
    (!district||r.district===district)&&(!station||r.station===station)&&
    (!dist||(dist<10?r.walk<=dist:r.meters<=dist))&&
    (!filters.linked||r.brand)&&
    (!filters.verified||r.nv)&&(!el("bookable").checked||r.nv?.booking)&&
    (!el("capacity").checked||r.max>=Number(guests.value))&&
    (!filters.budget||r.hourly>0&&r.hourly<=Number(filters.budget))&&
    (!favoritesOnly||favorites.has(r.id))&&
    filters.features.every(k=>features[k].test(r.search))&&terms.every(t=>r.search.includes(t)));
  const linked=scope.filter(r=>r.brand), checked=linked.filter(r=>r.s), failed=linked.length-checked.length;
  const only=el("available").checked;
  results=only?scope.filter(r=>r.ok):scope;
  const theme=themes[el("occasion").value];
  if(origins.length)for(const r of results)r.farthest=farthest(r);
  const key={walk:"meters",price:"total",hourly:"hourly",package:"package"}[el("sort").value];
  const rank=r=>r.nv?.booking?0:r.nv?1:2;
  results.sort((a,b)=>(origins.length?a.farthest-b.farthest:0)||
    (theme?Number(theme.test(b.search))-Number(theme.test(a.search)):0)||(key?(a[key]??Infinity)-(b[key]??Infinity):rank(a)-rank(b))||
    (a.meters??Infinity)-(b.meters??Infinity));
  el("count").textContent=results.length.toLocaleString("ko-KR")+"곳";
  el("catalog").textContent="네이버 예약 "+results.filter(r=>r.nv?.booking).length+"곳";
  const missing=scope.length-linked.length;
  el("tip").textContent=[origins.length?origins.join(" · ")+" 출발 · 최장 직선거리 짧은 순":"",theme?el("occasion").value+" 관련 키워드 우선":"",origins.length||theme?"이후 "+el("sort").selectedOptions[0].textContent:""].filter(Boolean).join("  /  ");
  const summary=!scope.length?"조건에 맞는 후보 없음":!linked.length?"현재 조건에서 날짜별 예약 미연동":
    loading?"예약 조회 중…":!date.validity.valid?"이용 날짜를 확인하세요":
    [data?.checked,checked.length+"곳 조회",failed?failed+"곳 조회 실패":"",missing?missing+"곳 미연동":""].filter(Boolean).join(" · ");

  el("status").textContent=summary;
  el("refresh").hidden=!linked.length;
  el("favCount").textContent=favorites.size;
  el("faves").setAttribute("aria-pressed",favoritesOnly);
  const applied=[filters.walk&&el("walk").querySelector('option[value="'+Number(filters.walk)+'"]')?.text,
    filters.budget&&"시간당 "+won(Number(filters.budget))+" 이하",filters.linked&&"요금 연동",filters.verified&&"네이버 등록명",...filters.features].filter(Boolean);
  el("filterCount").textContent=applied.length||"";
  el("active").textContent=applied.join("  ·  ");
  el("cards").replaceChildren();
  const selected=results.find(r=>r.id===mapChoice);
  if(selected){
    el("cards").innerHTML='<div class="focusCard"><button class="go" id="backToResults">← 전체 검색 결과</button>'+card(selected)+'</div>';
    el("more").hidden=true;icons();
    el("backToResults").onclick=()=>{mapChoice=null;render()};
    return;
  }
  mapChoice=null;
  if(preserveLimit!==true)limit=pageSize;
  append(0);
  if(!results.length){
    let message="조건에 맞는 장소가 없어요. 필터를 조정해 보세요.";
    if(favoritesOnly&&!favorites.size)message="하트를 눌러 관심 있는 장소를 저장해 보세요.";
    else if(only&&scope.length){
      message=!linked.length?"이 지역과 조건에는 예약 일정을 확인할 수 있는 공간이 없습니다.":loading?"조회 중입니다…":
        !date.validity.valid?"날짜를 확인하세요.":failed?"일부 또는 전체 조회에 실패했습니다. 다시 조회해 주세요.":
        checked.every(r=>r.state==="예약 불가")?"일정이 연동된 장소는 해당 시간에 예약할 수 없습니다.":"연동된 장소의 시간 또는 인원 조건을 확인하세요.";
    }
    el("cards").innerHTML=`<div class="empty">${message}${only?'<button id="undo">예약 가능 필터 해제</button>':""}</div>`;
    if(only)el("undo").onclick=()=>{el("available").checked=false;render()};
  }
  save();
}
el("more").onclick=()=>{limit+=pageSize;append(limit-pageSize)};
el("cards").addEventListener("click",e=>{
  const button=e.target.closest("[data-fav]");
  if(!button)return;
  const id=button.dataset.fav;
  if(favorites.has(id))favorites.delete(id);else favorites.add(id);
  store("party-saved",[...favorites]);
  button.setAttribute("aria-pressed",favorites.has(id));
  el("favCount").textContent=favorites.size;
  if(favoritesOnly)render(true);
});
el("faves").onclick=()=>{favoritesOnly=!favoritesOnly;render()};
el("features").innerHTML=Object.keys(features).map(k=>`<label class="chip"><input type="checkbox" value="${k}">${k}</label>`).join("");
function populate(f){
  for(const k of ["walk","budget"])el(k).value=f[k];
  for(const k of ["linked","verified","remember"])el(k).checked=f[k];
  for(const field of el("features").querySelectorAll("input"))field.checked=f.features.includes(field.value);
}
el("settings").onclick=()=>{populate(filters);el("panel").showModal()};
el("close").onclick=()=>el("panel").close();
el("clear").onclick=()=>populate({...defaults,remember:el("remember").checked});
el("options").onsubmit=e=>{
  e.preventDefault();
  filters={walk:el("walk").value,budget:el("budget").value,linked:el("linked").checked,
    verified:el("verified").checked,remember:el("remember").checked,
    features:[...el("features").querySelectorAll("input:checked")].map(f=>f.value)};
  el("panel").close();render();
};
for(const id of ["guests","station","available","capacity","bookable","sort"])el(id).onchange=render;
el("district").onchange=()=>{stations();render()};
el("query").oninput=render;
el("reset").onclick=()=>{
  for(const id of ["district","station","sort","period"])el(id).selectedIndex=0;
  for(const id of ["available","bookable","capacity"])el(id).checked=false;
  origins=[];el("occasion").value="";filters={...defaults};favoritesOnly=false;
  el("query").value="";
  guests.value="5";
  date.value=shift(kst().slice(0,10),1);
  stations();load();
};
date.onchange=el("period").onchange=el("refresh").onclick=load;
window.addEventListener("DOMContentLoaded",icons);
catalog();
