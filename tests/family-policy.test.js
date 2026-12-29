'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),data=JSON.parse(fs.readFileSync(path.join(root,'venues.json'),'utf8'));
const app=fs.readFileSync(path.join(root,'app.js'),'utf8'),schedule=fs.readFileSync(path.join(root,'schedule.js'),'utf8');
global.PinSchedule=require(path.join(root,'js/pin-schedule.js'));const F=require(path.join(root,'js/family-map.js'));
const all=data.flatMap(v=>v.meetings.map(m=>({v,m})));
const snip=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert(i>=0&&j>i);return app.slice(i,j)};
let today='2027-01-01';
const ctx=vm.createContext({FamilyMap:F,PinSchedule:{jstNow:()=>({date:today})},window:{},SpecialEvents:{findAllForVenue:()=>[]}});
vm.runInContext(snip('function getDateLabel(','/* iPhone')+snip('function dgoPinCategory(','function makeIcon(')+snip('function formatDate(','function buildSpecialEventSection(')+snip('function favoriteBtnHTML(','function setFavoriteButton(')+snip('function escapeHtml(','function escapeEventAttr(')+'function buildSpecialEventSection(){return "";}globalThis.T={buildPopup,buildSheetContent,dgoPinCategory,dgoPinSpec,dgoPinMarkup,isMapMedicalVenue};',ctx);
const T=ctx.T;
test('全国家族判定統一、公式名称補完、誤分類防止',()=>{
 const family=all.filter(({m})=>F.isFamilyMeeting(m));assert.equal(family.length,153);
 assert.equal(family.filter(({m})=>m.family_meeting===1).length,153);
 for(const {m} of all)assert.equal(F.categoryOf(m),m.category);
 assert.equal(all.find(({m})=>m.meeting_id===482).m.category,'女性');
 assert.equal(all.find(({m})=>m.meeting_id===2001).m.category,'家族');
 assert.equal(all.find(({m})=>m.meeting_id===2070).m.category,'本人向け');
 assert.equal(all.find(({m})=>m.meeting_id===1415).m.category,'本人向け');
 assert.equal(family.filter(({m})=>m.display_name?.includes('あゆの会')).length,8);
 assert.equal(family.filter(({m})=>m.display_name?.includes('いじゅの花')).length,1);
 assert.equal(F.familyLabel({name:'本人会・家族会'}),'本人・家族');
 assert.equal(F.familyLabel({name:'家族会みやび8周年記念大会',meeting_type:'特別例会'}),'家族向け行事');
 assert.equal(F.familyLabel({name:'家族のみ参加'}),'家族のみ');
});
test('家族マップは家のアイコン、普通マップは直近日程の分類で描画',()=>{
 const now=new Date('2026-12-29T00:00:00+09:00');
 let n=0;
 for(const v of data){
  if(T.isMapMedicalVenue(v))continue;
  const p=F.withEffectiveOccurrence(v,now);
  if(!p)continue;n++;
  assert.equal(T.dgoPinCategory(p.effective_meeting),'家族');
  assert.match(T.dgoPinMarkup(T.dgoPinSpec(p.next_date,p.start_time,T.dgoPinCategory(p.effective_meeting),'2026-12-29')),/#FFD933/);
 }
 assert(n>100);console.log('family map eligible public venues excluding medical',n);
 const mixed={id:1,meetings:[{meeting_id:1,name:'通常例会',next_date:'2026-12-29',start_time:'19:00'},{meeting_id:2,name:'家族会',next_date:'2026-12-30',start_time:'19:00'}]};
 const p=global.PinSchedule.withEffectiveOccurrence(mixed,now);
 assert.equal(T.dgoPinCategory(p.effective_meeting),'本人向け');
 assert.equal(T.dgoPinCategory(F.withEffectiveOccurrence(mixed,now).effective_meeting),'家族');
});
test('実際のポップアップとボトムシートに家族アイコン・別名、医療会場は非表示',()=>{
 const entry=all.find(({m})=>m.meeting_id===1463);assert(entry);today=entry.m.next_date||'2027-01-01';
 for(const fn of [T.buildPopup,T.buildSheetContent]){
  const text=fn({...entry.v,meetings:[entry.m]});assert.match(text,/🏠/);assert.match(text,/あゆの会/);
  const hospital=data.find(v=>v.id===42);assert.equal(fn(hospital),'');
 }
 assert.match(schedule,/family_label: window\.FamilyMap/);assert.match(schedule,/e\.display_name \|\| e\.meeting_name/);
});
