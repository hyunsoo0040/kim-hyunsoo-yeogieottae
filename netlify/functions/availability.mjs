import {rooms,periods,kst,shift} from "../../rooms.mjs";

async function post(url,body){
  const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(6500)});
  if(!res.ok) throw Error("Provider unavailable");
  return res.json();
}

async function play(room,date,period){
  const s=await post("https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-site",
    {action:"slot",date,branch:room.name,pkg:period});
  if(!s.ok || typeof s.free!=="boolean" || !/^\d\d:\d\d ~ (익일 )?\d\d:\d\d$/.test(s.time)) throw Error("Invalid slot");
  const rate=s.deal_rate??0;
  const base=Number.isFinite(s.regular)&&s.regular>0&&rate>=0&&rate<=100?
    Math.round(s.regular*(100-rate)/100000)*1000:null;
  return {time:s.time,free:s.free,base,included:5,extra:20000};
}

const spaces={
  healing:["68d4eb8a4ef7bda37e1f5e7b",8,25000,30000],
  screen:["68f5915e19d36c849c53fe6e",10,20000,25000],
  cozy:["68f58fbd3ad9bdf28c2b2f20",8,10000,12000]
};
function minutes(t){
  if(!/^\d{1,2}:[0-5]\d$/.test(t)) throw Error("Unknown time");
  return Number(t.split(":")[0])*60+Number(t.slice(-2));
}
export function overlaps(row,date,start,end){
  const offset=(Date.parse(row.date)-Date.parse(date))/60000;
  if(!Number.isFinite(offset)) throw Error("Unknown date");
  const a=minutes(row.start),b=minutes(row.end);
  return offset+a<end && offset+b+(b<=a?1440:0)>start;
}
async function space(room,date,period){
  const [code,included,weekday,weekend]=spaces[room.id];
  const r=await post("https://ggit.co.kr/api/reservation/getRoomAvailableTimes",{
    params:{start_date:shift(date,-1),end_date:shift(date,1),code},queryType:"select"});
  if(r.status!==200||!Array.isArray(r.data)) throw Error("Unknown schedule");
  const [start,end]={day:[12,15],night:[19,22],full:[12,22]}[period];
  const holiday=[0,6].includes(new Date(date).getUTCDay())||date==="2026-12-25"||date==="2027-01-01";
  return {time:start+":00 ~ "+end+":00",free:!r.data.some(row=>overlaps(row,date,start*60,end*60)),
    base:(holiday?weekend:weekday)*(end-start),included,extra:room.id==="cozy"?0:(holiday?2500:2000)*(end-start)};
}
export default async function(req){
  const q=new URL(req.url).searchParams,date=q.get("date"),period=q.get("period");
  const today=kst().slice(0,10);
  if(req.method!=="GET"||!Object.hasOwn(periods,period)||!/^\d{4}-\d\d-\d\d$/.test(date)||
    !Number.isFinite(Date.parse(date))||shift(date,0)!==date||date<today||date>shift(today,60))
    return new Response("Invalid selection",{status:400});
  const result=await Promise.all(rooms.map(async room=>{
    try{
      const slot=await (room.slug?play:space)(room,date,period);
      return [room.id,slot];
    }catch{return [room.id,null]}
  }));
  return Response.json({slots:Object.fromEntries(result),checked:kst().slice(11,16)},
    {headers:{"Cache-Control":"no-store","Netlify-CDN-Cache-Control":"public, s-maxage=30"}});
}
