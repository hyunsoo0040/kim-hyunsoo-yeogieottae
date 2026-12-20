import {meetingTools,split,inBand} from "./tools.mjs";
const people=document.querySelector("#people");
for(let n=1;n<=100;n++)people.add(new Option(n+"명",n,false,n===5));
const purpose=document.querySelector("#purpose");
const sheet=document.querySelector("#stayFilters");
const viewStay=item=>({
  id:item.no,name:item.name,point:item.mapPlace?[item.mapPlace.lat,item.mapPlace.lon]:null,
  distance:item.stationDistanceLabel, cost:priceLabel(item),
  split:getPrices(item.no).length?split(minPrice(item.no),people.value):"",
  tags:[...item.categories,...item.points].join(" · "),status:"숙소 문의",
  url:location.origin+location.pathname+"?stay="+item.no
});
function priceLabel(item){
 const best=getPrices(item.no).sort((a,b)=>a.price-b.price)[0];
 if(!best)return "요금 확인 필요";
 return formatWon(Number(best.price))+"부터 · "+(best.customIndex>=0?"직접 입력":(best.checkedAt||"확인일 미상")+" 참고가");
}
const meeting=meetingTools("pension",()=>state.items.map(viewStay),id=>state.favorites.has(id),openDetail);
const DISTANCE_BANDS = ["1km 이내", "1.5km 이내", "2km 이내", "2km 이상", "거리 확인 필요"];

const state = {
  items: [],
  selectedCategories: new Set(),
  selectedPoints: new Set(),
  selectedDistances: new Set(),
  favorites: new Set(readStored("hyunsu-favorites", [])),
  matchMode: "all",
  query: "",
  sort: "recommended",
  selectedId: null,
  favoritesOnly: false,
  prices: readStored("hyunsu-prices", {}),
};

function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback;
    return value && typeof value === "object" && !Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function saveStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    console.warn("브라우저 저장이 제한되어 이번 방문에만 변경 내용이 유지됩니다.");
  }
}

const el = {};

document.addEventListener("DOMContentLoaded", async () => {
  bindElements();
  document.addEventListener("error", (event) => {
    const image = event.target;
    if (image instanceof HTMLImageElement && !image.dataset.fallback) {
      image.dataset.fallback = "true";
      image.alt += " 사진을 불러올 수 없습니다";
      image.src = "./assets/unavailable.svg";
    }
  }, true);
  await loadStays();
});

async function loadStays() {
  el.cards.textContent = "숙소를 불러오는 중입니다…";
  try {
    const response = await fetch("./data.json", { signal: window.AbortSignal?.timeout?.(12000) });
    if (!response.ok) throw new Error(response.status);
    const items = await response.json();
    if (!Array.isArray(items) || !items.length) throw new Error("숙소 목록 오류");
    state.items = items;
  } catch {
    el.cards.innerHTML = '<p role="alert">숙소 목록을 불러오지 못했습니다. <button class="chip" type="button">다시 시도</button></p>';
    el.cards.querySelector("button").addEventListener("click", loadStays);
    return;
  }
  bindEvents();
  people.onchange=purpose.onchange=()=>render();
  document.querySelector("#mapView").onclick=()=>meeting.mapView(filteredItems().map(viewStay));
  document.querySelector("#openFilters").onclick=()=>sheet.showModal();
  document.querySelector("#doneFilters").onclick=()=>sheet.close();
  meeting.init();
  const target=new URLSearchParams(location.search).get("stay");
  if(state.items.some(i=>i.no===target))openDetail(target);
  state.query = el.searchInput.value.trim().toLowerCase();
  state.sort = el.sortSelect.value;
  renderFilters();
  render();
}

function bindElements() {
  el.categoryFilters = document.querySelector("#categoryFilters");
  el.pointFilters = document.querySelector("#pointFilters");
  el.distanceFilters = document.querySelector("#distanceFilters");
  el.categoryCount = document.querySelector("#categoryCount");
  el.pointCount = document.querySelector("#pointCount");
  el.distanceCount = document.querySelector("#distanceCount");
  el.searchInput = document.querySelector("#searchInput");
  el.resultCount = document.querySelector("#resultCount");
  el.cards = document.querySelector("#cards");
  el.detailPanel = document.querySelector("#detailPanel");
  el.detailModal = document.querySelector("#detailModal");
  el.resetFilters = document.querySelector("#resetFilters");
  el.matchAll = document.querySelector("#matchAll");
  el.matchAny = document.querySelector("#matchAny");
  el.sortSelect = document.querySelector("#sortSelect");
  el.favoriteViewButton = document.querySelector("#favoriteViewButton");
  el.favoriteCount = document.querySelector("#favoriteCount");
}

function bindEvents() {
  el.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value.trim().toLowerCase();
    render();
  });

  el.resetFilters.addEventListener("click", () => {
    state.selectedCategories.clear();
    state.selectedPoints.clear();
    state.selectedDistances.clear();
    state.favoritesOnly = false;
    state.query = "";
    el.searchInput.value = "";
    people.value="5";purpose.value="";
    state.sort=el.sortSelect.value="recommended";
    state.matchMode="all";
    el.matchAll.classList.add("active");
    el.matchAny.classList.remove("active");
    renderFilters();
    render();
  });

  el.matchAll.addEventListener("click", () => setMatchMode("all"));
  el.matchAny.addEventListener("click", () => setMatchMode("any"));
  el.sortSelect.addEventListener("change", (event) => {
    state.sort = event.target.value;
    render();
  });
  el.favoriteViewButton.addEventListener("click", () => {
    state.favoritesOnly = !state.favoritesOnly;
    render();
  });

  document.querySelectorAll("[data-close-detail]").forEach((button) => {
    button.addEventListener("click", closeDetail);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDetail();
  });
}

function setMatchMode(mode) {
  state.matchMode = mode;
  el.matchAll.classList.toggle("active", mode === "all");
  el.matchAny.classList.toggle("active", mode === "any");
  render();
}

function renderFilters() {
  const categories = unique(state.items.flatMap((item) => item.categories));
  const points = unique(state.items.flatMap((item) => item.points))
    .sort((a, b) => scorePoint(b) - scorePoint(a) || a.localeCompare(b, "ko"));
  const distances = DISTANCE_BANDS.filter(band => state.items.some(item=>inBand(item.stationDistanceKm,band)));

  el.categoryCount.textContent = `${categories.length}개`;
  el.pointCount.textContent = `${points.length}개`;
  el.distanceCount.textContent = `${distances.length}개`;
  el.categoryFilters.innerHTML = categories.map((category) => chip(category, "category")).join("");
  el.pointFilters.innerHTML = points.map((point) => chip(point, "point")).join("");
  el.distanceFilters.innerHTML = distances.map((distance) => chip(distance, "distance")).join("");

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      const group = button.dataset.filter;
      const value = button.dataset.value;
      const target = filterSet(group);
      if(group==="distance"&&!target.has(value))target.clear();
      target.has(value) ? target.delete(value) : target.add(value);
      renderFilters();
      render();
    });
  });

  refreshIcons();
}

function filterSet(group) {
  if (group === "category") return state.selectedCategories;
  if (group === "distance") return state.selectedDistances;
  return state.selectedPoints;
}

function chip(value, group) {
  const active = filterSet(group).has(value) ? " active" : "";
  return `<button class="chip${active}" type="button" data-filter="${group}" data-value="${escapeAttr(value)}">${escapeHtml(value)}</button>`;
}

function render() {
  const items = filteredItems();
  const n=state.selectedCategories.size+state.selectedPoints.size;
  document.querySelector("#openFilters").textContent="상세 필터"+(n?" "+n:"");
  document.querySelector("#doneFilters").textContent=items.length+"곳 보기";
  el.resultCount.textContent = `${items.length}개`;
  el.cards.innerHTML = items.length ? items.map(cardTemplate).join("") : emptyResults();
  el.favoriteCount.textContent = state.favorites.size;
  el.favoriteViewButton.classList.toggle("active", state.favoritesOnly);

  document.querySelectorAll("[data-select]").forEach((button) => {
    button.addEventListener("click", () => openDetail(button.dataset.select));
  });

  document.querySelectorAll("[data-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleFavorite(button.dataset.favorite));
  });

  refreshIcons();
}

function filteredItems() {
  const selectedCategories = [...state.selectedCategories];
  const selectedPoints = [...state.selectedPoints];
  const selectedDistances = [...state.selectedDistances];
  let items = state.items.filter((item) => {
    const haystack = [item.name, item.address, item.info, item.stationDistanceLabel, ...item.categories, ...item.points].join(" ").toLowerCase();
    const queryMatch = !state.query || haystack.includes(state.query);
    const favoriteMatch = !state.favoritesOnly || state.favorites.has(item.no);
    const categoryMatch = !selectedCategories.length || selectedCategories.every((category) => item.categories.includes(category));
    const distanceMatch = !selectedDistances.length || selectedDistances.some(band=>inBand(item.stationDistanceKm,band));
    const pointMatch = !selectedPoints.length || (
      state.matchMode === "all"
        ? selectedPoints.every((point) => item.points.includes(point))
        : selectedPoints.some((point) => item.points.includes(point))
    );
    return queryMatch && favoriteMatch && categoryMatch && distanceMatch && pointMatch;
  });

  if (state.sort === "name") {
    items = items.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  } else if (state.sort === "price") {
    items = items.sort((a, b) => minPrice(a.no) - minPrice(b.no));
  } else if (state.sort === "distance") {
    items = items.sort((a, b) => distanceValue(a) - distanceValue(b));
  } else {
    items = items.sort((a, b) => b.categories.length - a.categories.length || distanceValue(a) - distanceValue(b));
  }
  if(purpose.value){
    const score=r=>Number([...r.points,...r.categories,r.info].join(" ").includes(purpose.value));
    items.sort((a,b)=>score(b)-score(a));
  }
  return items;
}

function cardTemplate(item) {
  const prices = getPrices(item.no);
  const priceText=priceLabel(item);
  const favorite = state.favorites.has(item.no);
  const tags = [...item.categories, item.stationDistanceBand, ...item.points].slice(0, 8).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("");
  return `
    <article class="card">
      <div class="card-image">
        <img src="${escapeAttr(item.image)}" alt="${escapeAttr(item.name)}" loading="lazy">
        <span class="badge">${escapeHtml(item.categories[0] || "숙소")}</span>
        <button class="favorite-float${favorite ? " active" : ""}" type="button" data-favorite="${escapeAttr(item.no)}" title="찜하기">
          <i data-lucide="heart"></i>
        </button>
      </div>
      <div class="card-body">
        <h3>${escapeHtml(item.name)}</h3>
        <p class="address">${escapeHtml(item.address || "주소 정보 없음")}</p>
        <p class="distance"><i data-lucide="train-front"></i>${escapeHtml(item.stationDistanceLabel || "대성리역 거리 확인 필요")}</p>
        <div class="tag-row">${tags}</div>
        <p class="meta">${escapeHtml(priceText)}${prices.length?`<br>1인 약 ${split(minPrice(item.no),people.value)} · ${people.value}명 단순 분할`:""}</p>
        <div class="card-actions">
          <button class="small-link primary" type="button" data-select="${escapeAttr(item.no)}">
            <i data-lucide="panel-top-open"></i>
            상세
          </button>
          <button class="small-link${favorite ? " picked" : ""}" type="button" data-favorite="${escapeAttr(item.no)}">
            <i data-lucide="heart"></i>
            ${favorite ? "찜해제" : "찜하기"}
          </button>
          <a class="price-button" href="${escapeAttr(item.naver)}" target="_blank" rel="noreferrer">
            <i data-lucide="search-check"></i>
            네이버
          </a>
        </div>
      </div>
    </article>
  `;
}

function openDetail(id) {
  state.selectedId = id;
  renderDetail();
  el.detailModal.classList.add("open");
  el.detailModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeDetail() {
  el.detailModal.classList.remove("open");
  el.detailModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

function renderDetail() {
  const item = state.items.find((entry) => entry.no === state.selectedId);
  if (!item) {
    el.detailPanel.innerHTML = "";
    return;
  }

  const favorite = state.favorites.has(item.no);
  const prices = getPrices(item.no);
  const customPrices = getCustomPrices(item.no);
  const priceRows = prices.length
    ? prices.map((room) => `
        <div class="price-row">
          <strong>${escapeHtml(room.room)}<small> · ${room.customIndex>=0?"직접 입력":escapeHtml(room.checkedAt||"확인일 미상")+" 참고가"}</small></strong>
          <span>${formatWon(Number(room.price))}</span>
          ${room.customIndex >= 0 ? `<button class="ghost-button" type="button" data-remove-price="${room.customIndex}" title="가격 삭제"><i data-lucide="trash-2"></i></button>` : ""}
        </div>
      `).join("")
    : `<div class="price-row"><strong>객실 가격</strong><span>${escapeHtml(item.priceStatus)}</span></div>`;

  el.detailPanel.innerHTML = `
    <img class="detail-image" src="${escapeAttr(item.image)}" alt="${escapeAttr(item.name)}">
    <div class="detail-body">
      <div class="detail-title-row">
        <div>
          <h2 id="detailTitle">${escapeHtml(item.name)}</h2>
          <p class="address">${escapeHtml(item.address || "주소 정보 없음")}</p>
        </div>
        <button class="small-link${favorite ? " picked" : ""}" type="button" data-detail-favorite="${escapeAttr(item.no)}">
          <i data-lucide="heart"></i>
          ${favorite ? "찜해제" : "찜하기"}
        </button>
      </div>

      <div class="distance-card">
        <i data-lucide="train-front"></i>
        <div>
          <strong>${escapeHtml(item.stationDistanceLabel || "대성리역 거리 확인 필요")}</strong>
          <p>${escapeHtml(item.stationDistanceMethod || "주소 기반 추정")} · 기준 좌표 37.68385, 127.37959</p>
        </div>
      </div>

      <div class="tag-row">${[...item.categories, ...item.points].map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>

      <div class="detail-block">
        <h3>객실 참고가</h3><p class="notice">예약 확정가가 아닙니다. 정원과 추가 요금은 숙소에 확인하세요.</p>
        <div class="price-box">${priceRows}</div>
        <form class="price-form" id="priceForm">
          <input id="roomName" placeholder="객실명" autocomplete="off">
          <input id="roomPrice" placeholder="가격" inputmode="numeric" autocomplete="off">
          <button type="submit" title="가격 추가"><i data-lucide="plus"></i></button>
        </form>
        <p class="notice">네이버 예약 가격은 날짜와 재고에 따라 바뀌므로 버튼으로 확인하고, 필요한 객실 가격을 입력하면 이 브라우저에 저장됩니다.</p>
      </div>

      <div class="detail-block">
        <h3>연락처</h3>
        <p class="info">${escapeHtml(item.call || "전화번호 정보 없음")}</p>
      </div>

      <div class="detail-block">
        <h3>소개</h3>
        <p class="info">${escapeHtml(item.info || "상세 설명 없음")}</p>
      </div>

      <div class="card-actions detail-block">
        ${item.homepage ? `<a class="small-link" href="${escapeAttr(item.homepage)}" target="_blank" rel="noreferrer"><i data-lucide="home"></i> 홈페이지</a>` : ""}
        ${item.reservation ? `<a class="small-link" href="${escapeAttr(item.reservation)}" target="_blank" rel="noreferrer"><i data-lucide="calendar-check"></i> 예약</a>` : ""}
        ${item.mapRouteUrl ? `<a class="small-link" href="${escapeAttr(item.mapRouteUrl)}" target="_blank" rel="noreferrer"><i data-lucide="route"></i> 카카오 경로</a>` : ""}
        <a class="price-button" href="${escapeAttr(item.naver)}" target="_blank" rel="noreferrer"><i data-lucide="search-check"></i> 네이버 가격</a>
      </div>
    </div>
  `;

  document.querySelector("[data-detail-favorite]").addEventListener("click", () => {
    toggleFavorite(item.no);
    renderDetail();
  });

  document.querySelector("#priceForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const room = document.querySelector("#roomName").value.trim() || "객실";
    const price = Number(document.querySelector("#roomPrice").value.replace(/[^\d]/g, ""));
    if (!price) return;
    state.prices[item.no] = [...getCustomPrices(item.no), { room, price }];
    savePrices();
    render();
    renderDetail();
  });

  document.querySelectorAll("[data-remove-price]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.removePrice);
      state.prices[item.no] = customPrices.filter((_, roomIndex) => roomIndex !== index);
      savePrices();
      render();
      renderDetail();
    });
  });

  refreshIcons();
}

function toggleFavorite(id) {
  state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
  saveStored("hyunsu-favorites", JSON.stringify([...state.favorites]));
  render();
}

function getPrices(id) {
  const item = state.items.find((entry) => entry.no === id);
  const sourcePrices = Array.isArray(item?.rooms) ? item.rooms.map((room) => ({ ...room, customIndex: -1 })) : [];
  const customPrices = getCustomPrices(id).map((room, index) => ({ ...room, customIndex: index }));
  return [...sourcePrices, ...customPrices];
}

function getCustomPrices(id) {
  return Array.isArray(state.prices[id]) ? state.prices[id] : [];
}

function minPrice(id) {
  const prices = getPrices(id).map((room) => Number(room.price)).filter(Boolean);
  return prices.length ? Math.min(...prices) : Number.MAX_SAFE_INTEGER;
}

function distanceValue(item) {
  return Number.isFinite(item.stationDistanceKm) ? Number(item.stationDistanceKm) : Number.MAX_SAFE_INTEGER;
}

function savePrices() {
  saveStored("hyunsu-prices", JSON.stringify(state.prices));
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function scorePoint(point) {
  return state.items.filter((item) => item.points.includes(point)).length;
}

function emptyResults() {
  const text = state.favoritesOnly ? "찜한 숙소가 아직 없습니다." : "선택한 조건에 맞는 숙소가 없습니다.";
  return `<div class="empty-results">${text}</div>`;
}

function formatWon(value) {
  return `${value.toLocaleString("ko-KR")}원`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;",
  }[char]));
}

function escapeAttr(value = "") {
  return escapeHtml(value);
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}
