import {getStore} from "@netlify/blobs";
const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;
const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export default async function handler(req){
  const url=new URL(req.url);
  const id=url.searchParams.get("id");
  const store=getStore({name:url.hostname==="kim-hyunsoo-yeogieottae.netlify.app"?"meetings":"meeting-previews",consistency:"strong"});
  let input;
  if(req.method==="POST"){
    if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length"))>1024)return reply({},400);
    input=await req.json().catch(()=>null);
    if(!input)return reply({},400);
  }else if(req.method!=="GET")return reply({},405);
  if(!id){
    const {ids,kind}=input||{};
    if(!["party","pension"].includes(kind)||!Array.isArray(ids)||ids.length<2||ids.length>6||
      new Set(ids).size!==ids.length||!ids.every(i=>typeof i==="string"&&/^(n?\d{1,12}|yn|hd|yt|healing|cozy|screen)$/.test(i)))return reply({},400);
    const key=crypto.randomUUID();
    await store.setJSON(key,{kind,ids,created:Date.now()});
    return reply({id:key},201);
  }
  if(!uuid.test(id))return reply({},400);
  const poll=await store.get(id,{type:"json"});
  if(!poll)return reply({},404);
  if(input){
    if(!uuid.test(input.voter)||!poll.ids.includes(input.choice))return reply({},400);
    // Each browser has its own ballot. No shared counter to overwrite.
    await store.set(id+"/"+input.voter,input.choice);
  }
  const {blobs}=await store.list({prefix:id+"/"});
  const counts=Object.fromEntries(poll.ids.map(i=>[i,0]));
  for(let i=0;i<blobs.length;i+=15){
    const votes=await Promise.all(blobs.slice(i,i+15).map(b=>store.get(b.key)));
    for(const choice of votes)if(poll.ids.includes(choice))counts[choice]++;
  }
  return reply({...poll,counts});
}
