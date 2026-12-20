export const rooms = [
  {id:"yn",name:"연남루프탑점",slug:"yeonnam",exit:3,walk:1,max:16,tags:"노래방 · 빔프로젝터 · 루프탑"},
  {id:"hd",name:"홍대루프탑점",slug:"hongdae",exit:1,walk:5,range:true,max:16,tags:"PS5 · 닌텐도 스위치 · 보드게임"},
  {id:"yt",name:"연트럴파크점",slug:"yeontral",exit:3,walk:5,max:7,tags:"게이밍 PC · 좌식 의자 · 루프탑"},
  {id:"healing",name:"힐링 파티룸",max:30,tags:"150인치 스크린 · 마이크 · 취식"},
  {id:"screen",name:"스크린라운지",max:26,tags:"100인치 스크린 · 상영회 · 취식"},
  {id:"cozy",name:"코지룸",max:8,tags:"소파 좌석 · 소규모 모임"}
].map(r=>({
  walk:5,exit:2,...r,
  station:r.slug?"홍대입구역":"이대역",
  brand:r.slug?"플레이앤":"공간잇",
  photo:"./assets/"+r.id+(r.slug?".webp":".jpg"),
  url:r.slug?"https://playn.kr/book/?b="+r.slug:"https://ggit.co.kr/detail?roomId="+r.id
}));
export const periods={day:"낮",night:"저녁",full:"장시간"};
export const kst=()=>new Date(Date.now()+32400000).toISOString();
export const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
