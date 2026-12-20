import test from "node:test";
import assert from "node:assert/strict";
import {inBand,split} from "./tools.mjs";

test("Distance limits include closer stays and exclude missing coordinates",()=>{
  const distances=[null,0.5,1,1.4,1.5,2,2.1];
  assert.deepEqual(distances.filter(n=>inBand(n,"1.5km 이내")),[0.5,1,1.4,1.5]);
  assert.deepEqual(distances.filter(n=>inBand(n,"2km 이내")),[0.5,1,1.4,1.5,2]);
  assert.deepEqual(distances.filter(n=>inBand(n,"2km 이상")),[2,2.1]);
  assert.deepEqual(distances.filter(n=>inBand(n,"거리 확인 필요")),[null]);
});
test("Group split rounds up and preserves missing prices",()=>{
  assert.equal(split(240000,12),"20,000원");
  assert.equal(split(10000,3),"3,334원");
  assert.equal(split(null,5),"");
});
