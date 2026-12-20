const el=id=>document.getElementById(id);
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const won=n=>Math.ceil(n).toLocaleString("ko-KR")+"원";
export function meetingTools(kind,getAll,isSaved,show){

  const panel=document.createElement("dialog");
  panel.className="meeting";
  panel.innerHTML='<div class="meetingHead"><h2 id="meetingTitle"></h2><button aria-label="닫기">✕</button></div><div id="meetingBody"></div>';
  panel.setAttribute("aria-labelledby","meetingTitle");
  document.body.append(panel);
  const body=el("meetingBody");
  let map;
  panel.querySelector("button").onclick=()=>panel.close();
  panel.onclose=()=>{
    map?.remove();map=null;
    if(location.hash.startsWith("#vote="))history.replaceState(null,"",location.pathname+location.search);
  };
  const open=(title,html)=>{
    el("meetingTitle").textContent=title;body.innerHTML=html;
    if(!panel.open)panel.showModal();
  };
  function view(id){
    panel.close();show(id);
  }
  function mapView(rows){
    const located=rows.filter(r=>r.point);
    if(!located.length||!window.L)return open("지도 보기","지도에 표시할 위치가 없습니다. 목록에서 확인해 주세요.");
    open("지도 보기",`<p>검색 결과 중 ${located.length}곳 표시 · 좌표 미확인 ${rows.length-located.length}곳</p><div id="venueMap"></div><p id="tileMsg">숫자를 누르면 확대되고, 점을 누르면 장소가 보여요.</p>`);
    map=L.map("venueMap",{preferCanvas:true}).fitBounds(located.map(r=>r.point),{maxZoom:16,padding:[22,22]});
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
      .on("tileerror",()=>{if(el("tileMsg"))el("tileMsg").textContent="지도 일부를 불러오지 못했습니다. 목록에서 확인해 주세요."}).addTo(map);
    const cluster=L.markerClusterGroup({
      showCoverageOnHover:false,maxClusterRadius:42,
      iconCreateFunction:group=>L.divIcon({className:"groupPin",html:String(group.getChildCount()),iconSize:[35,35]})
    });
    for(const r of located){
      const marker=L.marker(r.point,{title:r.name,icon:L.divIcon({className:"venuePin",iconSize:[20,20]})});
      marker.bindPopup(()=>{
        const button=document.createElement("button");
        button.textContent=r.name+" 보기 →";button.onclick=()=>view(r.id);return button;
      });
      cluster.addLayer(marker);
    }
    map.addLayer(cluster);
  }
  const allById=()=>new Map(getAll().map(r=>[r.id,r]));
  function compare(){
    const saved=getAll().filter(r=>isSaved(r.id));
    if(!saved.length)return open("찜 비교","장소 사진의 하트를 눌러 비교할 후보를 담아 주세요.");
    open("찜 비교",`<p>최대 6곳을 비교하고 친구들과 투표해 보세요.</p>
      <div id="pick">${saved.map((r,i)=>`<label><input type="checkbox" value="${r.id}" ${i<6?"checked":""}> ${safe(r.name)}</label>`).join("")}</div>
      <div id="chart"></div>
      <p>투표 링크에는 선택한 장소만 공유됩니다. 이름, 출발역과 직접 입력한 가격은 공유되지 않습니다.</p>
      <button class="go" id="createPoll">투표 링크 만들기</button><p id="pollMsg" role="status"></p>`);
    const selected=()=>[...el("pick").querySelectorAll(":checked")].map(n=>n.value);
    function draw(){
      const ids=selected(),places=saved.filter(r=>ids.includes(r.id));
      const row=(title,fn)=>`<tr><th>${title}</th>${places.map(r=>`<td>${safe(fn(r)||"확인 필요")}</td>`).join("")}</tr>`;
      el("chart").innerHTML=places.length?`<table><tbody>${row("장소",r=>r.name)}${row("거리",r=>r.distance)}${row("가격",r=>r.cost)}${row("1인당",r=>r.split)}${row("인원",r=>r.size)}${row("특징",r=>r.tags)}${row("예약",r=>r.status)}</tbody></table>`:"";
      el("createPoll").disabled=ids.length<2;
      for(const field of el("pick").querySelectorAll("input"))field.disabled=!field.checked&&ids.length>=6;
      el("pollMsg").textContent=ids.length<2?"투표하려면 두 곳 이상 선택하세요.":"";
    }
    el("pick").onchange=draw;draw();
    el("createPoll").onclick=async e=>{
      e.currentTarget.disabled=true;
      try{
        const {id}=await request("",{kind,ids:selected()});
        if(!panel.open)return;
        location.hash="vote="+id;
      }catch{if(el("pollMsg")){draw();el("pollMsg").textContent="링크 생성에 실패했어요. 다시 시도해 주세요."}}
    };
  }
  async function request(id,input){
    const res=await fetch("/.netlify/functions/polls"+(id?"?id="+encodeURIComponent(id):""),input?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)}:{});
    if(!res.ok)throw Error();
    return res.json();
  }
  async function poll(input){
    const id=location.hash.slice(6);
    if(!location.hash.startsWith("#vote="))return;
    open("모임 장소 투표","투표를 불러오고 있어요…");
    try{
      const data=await request(id,input);
      if(!panel.open||id!==location.hash.slice(6))return;
      if(kind!==data.kind)throw Error();
      const catalog=allById();
      const key="voter-"+id;
      let voter,chosen;
      try{voter=localStorage.getItem(key);chosen=localStorage.getItem(key+"-choice")}catch{}
      voter=voter||crypto.randomUUID();
      if(input)chosen=input.choice;
      body.innerHTML=`<p>링크를 가진 사람은 누구나 참여할 수 있어요. 같은 브라우저에서 다시 투표하면 선택이 바뀝니다.</p>
        ${data.ids.map(k=>{const r=catalog.get(k);return `<div class="voteRow"><button data-info="${k}" ${r?"":"disabled"}>${safe(r?.name||"목록에서 제외된 장소")} ↗</button><strong>${data.counts[k]}표</strong><button data-vote="${k}" class="${chosen===k?"go":""}" ${r?"":"disabled"}>${chosen===k?"내 선택":"투표"}</button></div>`}).join("")}
        <p>장소 이름을 누르면 새 탭에서 확인할 수 있어요.</p>
        <input readonly aria-label="공유 링크" id="invite"><div class="shareButtons"><button id="copyLink" class="go">링크 복사</button><button id="updateVotes">결과 새로고침</button></div><p id="voteMsg" role="status"></p>`;
      el("invite").value=location.href;
      for(const btn of body.querySelectorAll("[data-info]"))btn.onclick=()=>window.open(catalog.get(btn.dataset.info).url,"_blank","noopener,noreferrer");
      for(const btn of body.querySelectorAll("[data-vote]"))btn.onclick=()=>{
        try{localStorage.setItem(key,voter)}catch{}
        poll({voter,choice:btn.dataset.vote});
      };
      if(input){try{localStorage.setItem(key+"-choice",chosen)}catch{}el("voteMsg").textContent="투표를 반영했습니다."}
      el("copyLink").onclick=async()=>{
        try{await navigator.clipboard.writeText(location.href);el("voteMsg").textContent="링크를 복사했습니다."}
        catch{el("invite").select();el("voteMsg").textContent="선택된 링크를 복사해 주세요."}
      };
      el("updateVotes").onclick=()=>poll();
    }catch{body.innerHTML='투표를 불러오지 못했어요. 링크를 확인해 주세요. <button>다시 조회</button>';body.querySelector("button").onclick=()=>poll()}
  }
  el("compare").onclick=compare;
  window.addEventListener("hashchange",()=>location.hash.startsWith("#vote=")?poll():panel.close());
  return {mapView,init:()=>poll()};
}
export function split(price,n){return price>0&&n>0?won(price/n):""}


export function inBand(km,band){
  if(!Number.isFinite(km))return band==="거리 확인 필요";
  return band.endsWith("이상")?km>=parseFloat(band):km<=parseFloat(band);
}
