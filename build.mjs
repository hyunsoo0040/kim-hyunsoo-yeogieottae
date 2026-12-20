import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import {rooms} from "./rooms.mjs";
import assert from "node:assert/strict";

const stays = JSON.parse(readFileSync("data.json", "utf8").replace(/^\uFEFF/, ""));
assert(stays.length && new Set(stays.map(item => item.no)).size === stays.length);
const files = ["index.html", "styles.css", "app.js", "data.json",
  "assets/lucide.min.js", "assets/lucide-LICENSE.txt", "assets/unavailable.svg"];
for (const { no, name, image } of stays) {
  assert.match(image, /^assets\/stay-\d+\.webp$/);
  assert.equal(image, `assets/stay-${no}.webp`, name);
  const bytes = readFileSync(image);
  assert(bytes.toString("ascii", 8, 12) === "WEBP" && bytes.readUInt32LE(4) + 8 === bytes.length, name);
  files.push(image);
}
const {listings} = JSON.parse(readFileSync("seoul.json","utf8"));
assert.equal(new Set(listings.map(r=>r.district)).size,25);
assert.equal(new Set(listings.map(r=>r.id)).size,listings.length);
assert(listings.every(r=>/^\d+$/.test(r.id)&&r.station&&Number.isFinite(r.meters)));
const places=JSON.parse(readFileSync("naver.json","utf8"));
assert.equal(new Set(places.map(p=>p.place)).size,places.length);
const {points}=JSON.parse(readFileSync("geo.json","utf8"));
for(const id of [...listings.map(r=>r.id),...places.map(p=>p.source||"n"+p.place)]){
  const [lat,lng]=points[id]||[];
  assert(lat>37&&lat<38&&lng>126&&lng<128,"Invalid location "+id);
}
const sources=places.filter(p=>p.source).map(p=>p.source);
assert.equal(new Set(sources).size,sources.length);
for(const p of places){
  assert(/^\d+$/.test(p.place) && p.name && p.district && p.station);
  assert(p.address && Number.isFinite(p.meters) && p.meters>=0);
  if(p.source)assert.equal(listings.find(r=>r.id===p.source)?.district,p.district);
  assert(!p.booking || /^https:\/\/m\.booking\.naver\.com\/booking\/\d+\/bizes\/\d+$/.test(p.booking));
}
files.push("tools.mjs","meeting.css","geo.json","naver.json","party.css","seoul.json","finder.css","party.html","party.mjs","rooms.mjs","pension.html",...rooms.map(room=>room.photo));
mkdirSync("dist/assets", { recursive: true });
for (const file of files) copyFileSync(file, `dist/${file}`);
console.log(`Prepared ${stays.length} stays for deployment.`);

for(const file of ["leaflet.js","leaflet.css"])copyFileSync("node_modules/leaflet/dist/"+file,"dist/"+file);
copyFileSync("node_modules/leaflet/LICENSE","dist/leaflet-license.txt");

for(const file of ["MarkerCluster.css","leaflet.markercluster.js"])copyFileSync("node_modules/leaflet.markercluster/dist/"+file,"dist/"+file);
copyFileSync("node_modules/leaflet.markercluster/MIT-LICENCE.txt","dist/markercluster-license.txt");
