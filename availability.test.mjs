import test from "node:test";
import assert from "node:assert/strict";
import lookup,{overlaps} from "./netlify/functions/availability.mjs";
test("Reject invalid filters before provider calls",async()=>{
  for(const query of ["date=2030-02-31&period=day","date=2026-12-25&period=bad","date=2020-01-01&period=day"]){
    assert.equal((await lookup(new Request("https://example.com/?"+query))).status,400);
  }
});
test("Booking end is exclusive and overnight reservations carry forward",()=>{
  const busy=(date,start,end)=>overlaps({date,start,end},"2026-12-25",7*60,10*60);
  assert.equal(busy("2026-12-25","10:00","12:00"),false);
  assert.equal(busy("2026-12-25","06:00","07:00"),false);
  assert.equal(busy("2026-12-25","09:30","12:00"),true);
  assert.equal(busy("2026-12-24","23:00","32:00"),true);
  assert.equal(busy("2026-12-24","23:00","08:00"),true);
  assert.throws(()=>busy("2026-12-25","unknown","10:00"));
});
