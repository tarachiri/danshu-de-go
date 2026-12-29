'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const root=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let today='2027-01-01';
const context=vm.createContext({
  FamilyMap:require('../js/family-map.js'),
  PinSchedule:{jstNow:()=>({date:today})}, window:{},
  SpecialEvents:{findAllForVenue:()=>[]}
});
const fragment=(a,b)=>{let i=app.indexOf(a),j=app.indexOf(b,i);assert(i>=0&&j>i);return app.slice(i,j);};
vm.runInContext(fragment('function getDateLabel(', '/* iPhone')+
 fragment('function formatDate(', 'function buildSpecialEventSection(')+
 fragment('function favoriteBtnHTML(', 'function setFavoriteButton(')+
 fragment('function escapeHtml(', 'function escapeEventAttr(')+
 'function buildSpecialEventSection(){return "";} globalThis.render=[buildPopup,buildSheetContent];',context);
const ordinary={name:'定例会',meeting_id:1,recurrence:'毎週金曜',next_date:'2027-01-08',start_time:'19:00',end_time:'21:00'};
const venue={facility_name:'会場',address:'東京都',official_url:'https://example.org/',calendar_url:'https://example.org/cal',needs_verification:1};
function render(m,v={}){return context.render.map(fn=>fn({...venue,...v,meetings:[m]}));}
function both(m,v,checks){for(const out of render(m,v))checks(out);}
const generic=/この例会の日程は変更になる場合があります|公式サイト.{0,8}で確認してください|最新情報は主催団体にご確認ください|事前に確認を|要確認/;
test('通常開催・計算日・公式日付・旧会場フラグに一律警告なし',()=>{
 for(const date_basis of ['official_schedule_calculated','recurrence_calculated','official_ical','official_pdf',undefined]){
  both({...ordinary,date_basis},{info_notice:'最新情報は主催団体にご確認ください。'},o=>{
   assert.doesNotMatch(o,generic);assert.match(o,/1\/8/);assert.match(o,/19:00/);assert.match(o,/https:\/\/example.org/);
   assert.match(o,/https:\/\/example.org\/cal/);
  });
 }
});
test('具体的な変更は日時と一緒に表示し注記はエスケープする',()=>{
 both({...ordinary,recurrence:'日程・会場変更',has_exception:false,exc_note:'PDFとiCalが相違・要確認 <b>'},{},o=>{
  assert.match(o,/1\/8/);assert.match(o,/PDFとiCalが相違・要確認 &lt;b&gt;/);assert.doesNotMatch(o,/<b>/);
 });
});
test('中止・例外・会場変更は従来バッジと具体的注意を維持',()=>{
 for(const [exc_type,exc_note,badge] of [['cancel','中止の連絡','中止'],['reschedule','1月延期','日程変更'],['exception','会場変更の連絡','会場変更'],['exception','未確認の理由','要確認']]){
 both({...ordinary,has_exception:true,exc_type,exc_note},{},o=>{assert(o.includes(exc_note));assert(o.includes(badge));});
 }
});
test('病院・不定期・季節の具体的注意を維持',()=>{
 for(const info_notice of ['参加前に責任者へご連絡ください。','開催日については責任者に連絡のうえご確認ください。'])both(ordinary,{info_notice},o=>assert(o.includes(info_notice)));
 both({...ordinary,name:'あおぞら例会'},{},o=>{assert.match(o,/季節や天候により開催地が変わる場合/);assert.doesNotMatch(o,generic);});
});
test('日程未定は明示し地図入口の全体注意を維持',()=>{
 both({...ordinary,next_date:null},{},o=>assert.match(o,/日程未定/));
 assert.match(html,/必ず公式サイトか責任者に確認してから行ってください/);
 assert.match(html,/app\.js\?v=20261229-family-policy/);
});
test('全国データの明示的変更は該当月に日時・注記を両方表示',()=>{
 const venues=JSON.parse(fs.readFileSync(path.join(root,'venues.json'),'utf8'));
 let moved=0, ordinary=0;
 for(const v of venues)for(const m of v.meetings||[]){
  if(m.next_date)today=m.next_date;
  for(const fn of context.render){
   const out=fn({...v,meetings:[m]});
   if (!out) { assert(context.isMapMedicalVenue(v)); continue; }
   assert.doesNotMatch(out,/この例会の日程は変更になる場合があります/);
   if(m.recurrence==='日程・会場変更'&&!m.has_exception&&m.exc_note&&m.next_date){
     assert(out.includes(m.exc_note.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;')));
     if(m.start_time)assert(out.includes(m.start_time)); moved++;
   }
   if(['official_schedule_calculated','recurrence_calculated'].includes(m.date_basis)&&!m.has_exception)ordinary++;
  }
 }
 assert(moved>0&&ordinary>0); console.log('rendered explicit moved notes:',moved,'and calculated cards:',ordinary);
});
