'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),data=JSON.parse(fs.readFileSync(path.join(root,'venues.json'),'utf8'));
const snippet=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert(i>=0&&j>i);return app.slice(i,j)};
const helper=snippet('function isMapMedicalVenue(','function buildPopup(');
const original=JSON.stringify(data);
const ctx=vm.createContext({window:{VENUES:data},VENUES:data,showToast:()=>{},switchTab:()=>{throw Error('medical jump must not switch')},setTimeout:()=>{throw Error('medical jump must not schedule')},document:{},console});
vm.runInContext(helper+snippet('function findVenueByCoords(','function setMapPanelExpanded(')+'globalThis.F={isMapMedicalVenue,mapVisibleVenues,findVenueByCoords,jumpToMarker};',ctx);
const F=ctx.F;
test('全国データの医療機関だけ非表示、元データ不変',()=>{
 const hidden=data.filter(F.isMapMedicalVenue),visible=F.mapVisibleVenues(data);
 const expected=data.filter(v=>/病院|病棟|日赤|ホスピタル|医療センター|医療院|クリニック|診療所|医院/.test(v.facility_name)||[1223,1558].includes(v.id));
 assert.deepEqual(hidden.map(v=>v.id),expected.map(v=>v.id));
 assert.equal(visible.length+hidden.length,data.length);assert.equal(JSON.stringify(data),original);
 console.log('full venues',data.length,'medical venues',hidden.length,'medical cards',hidden.reduce((n,v)=>n+v.meetings.length,0),'visible venues',visible.length);
 for(const id of [42,28,1788,1789,1223,1558,1448,1032])assert(hidden.some(v=>v.id===id),id);
 for(const id of [2062,1317,1364,1952,2219,370,2279])if(data.some(v=>v.id===id))assert(visible.some(v=>v.id===id),id);
});
test('新規医療施設名・病院敷地内、公共施設や例会名のみは除外しない',()=>{
 for(const x of [{facility_name:'新設こころ病院'},{facility_name:'医療法人○○クリニック'},{facility_name:'内科医院'},{facility_name:'名古屋診療所'},{facility_name:'集会所',address:'○○病院内'}])assert(F.isMapMedicalVenue(x));
 for(const x of [{facility_name:'精神保健福祉センター'},{facility_name:'病院前公民館'},{facility_name:'旧病院跡地地域会館'},{facility_name:'地域公民館',meetings:[{name:'病院支部家族会'}]},{id:1223,facility_name:'新しい市民公民館'}])assert(!F.isMapMedicalVenue(x));
});
test('直接ジャンプ・座標フォールバックで医療機関のカードを開かない',()=>{
 const v=data.find(x=>x.id===42);assert(v);
 F.jumpToMarker(v.id,v.lat,v.lng,v.facility_name);
 const fallback=F.findVenueByCoords(v.lat,v.lng);assert(!fallback||!F.isMapMedicalVenue(fallback));
 assert.match(app,/function openVenueSheet\(v\) \{\s*if \(isMapMedicalVenue\(v\)\) return;/);
 assert.match(app,/function buildPopup\(v\) \{\s*if \(isMapMedicalVenue\(v\)\) return '';/);
 assert.match(app,/function buildSheetContent\(v\) \{\s*if \(isMapMedicalVenue\(v\)\) return '';/);
 assert.match(app,/if \(!venue \|\| isMapMedicalVenue\(venue\) \|\| !venue.lat/);
 assert.match(app,/SpecialEvents.findFeaturedForVenues\(mapVisibleVenues\(VENUES\)\)/);
});
test('実際の地図フィルターで通常、家族、快適モードの医療ピンが生成されない',()=>{
 const nodes=new Map(),layer=()=>({clearLayers(){},addLayer(){}});
 const mapCtx=vm.createContext({window:{},VENUES:data,currentMode:'explore',familyMapActive:false,clusterGroup:layer(),comfortGroup:layer(),
 map:{hasLayer:()=>false,addLayer(){},removeLayer(){}},L:{marker:()=>({on(){}})},makeIcon:()=>null,
 PinSchedule:{withEffectiveOccurrence:v=>v},FamilyMap:{withEffectiveOccurrence:v=>({...v,family_meeting_count:1})},SpecialEvents:{findForVenue:()=>null},getDateLabel:()=> 'today',
 document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',value:'all',classList:{toggle(){}}});return nodes.get(id)}}});
 vm.runInContext(helper+snippet('function applyFilters() {','\ninitVenues();')+'globalThis.apply=applyFilters;',mapCtx);
 for(const [mode,family] of [['explore',false],['explore',true],['comfort',false]]){
  mapCtx.currentMode=mode;mapCtx.familyMapActive=family;mapCtx.apply();
  const ids=Object.keys(mapCtx.window._markers).map(Number);
  assert(ids.length>0);assert(ids.every(id=>!F.isMapMedicalVenue(data.find(v=>v.id===id))));
  assert(ids.includes(370));assert(!ids.includes(42));
 }
 assert.equal(JSON.stringify(data),original);
});
