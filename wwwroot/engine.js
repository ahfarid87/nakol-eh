/* Offline preview implementation; C# is authoritative in hosted mode. */
(function(g){
const order={breakfast:0,lunch:1,dinner:2};
const diff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const add=(d,i)=>new Date(Date.parse(d)+i*86400000).toISOString().slice(0,10);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function frequency(target,days){if(!(target>0)||!Number.isFinite(target))return 0;const w=clamp(Math.ceil(7/Math.max(target,.01)),7,56), e=target*w/7;return 22*clamp((e-days.filter(d=>d<w).length)/Math.max(e,1),-1,1);}
function rank(meals,{profile:p,date,slot,excluded=[]}){
 const byId=new Map(meals.map(m=>[m.id,m]));const past=p.history.filter(h=>byId.has(h.mealId)&&(h.date<date||(h.date===date&&order[h.slot]<order[slot])));
 return meals.flatMap(m=>{
 if(!m.slots.includes(slot)||p.blocked.includes(m.id)||excluded.includes(m.id)||m.ingredients.some(i=>p.avoid.includes(i))||m.minutes>p.maxMinutes||m.cost>p.budget)return [];
 const gt=p.targets[m.group]??-1,mt=p.mealTargets[m.id]??-1;if(gt===0||mt===0)return [];
 const state=i=>p.pantry[i]??'unknown';if(m.ingredients.some(i=>state(i)==='unavailable'))return [];
 const missing=m.ingredients.filter(i=>state(i)==='shop'),unknown=m.ingredients.filter(i=>!['home','shop'].includes(state(i)));
 if(!p.allowShopping&&(missing.length||unknown.length))return [];
 const md=past.filter(h=>h.mealId===m.id).map(h=>diff(date,h.date)),gd=past.filter(h=>byId.get(h.mealId).group===m.group).map(h=>diff(date,h.date)),last=md.length?Math.min(...md):null;
 const reasons=[];let score=30*(m.ingredients.length-missing.length-.65*unknown.length)/Math.max(1,m.ingredients.length);
 if(!missing.length&&!unknown.length)reasons.push('home');if(p.favorites.includes(m.id)){score+=20;reasons.push('favorite');}if(p.cuisines.includes(m.cuisine))score+=8;
 score+=last===null?16:16*clamp(last/14,0,1);if(last!==null&&last>=14)reasons.push('variety');if(last!==null&&last<=1)score-=32;
 const gf=frequency(gt,gd),mf=frequency(mt,md);score+=gf+mf;if(gf>8||mf>8)reasons.push('due');score+=5*(1-Math.min(m.minutes,90)/90)+(3-m.cost);
 return [{meal:m,score:Math.round(score*1000)/1000,missing,unknown,daysSince:last,reasons}];
 }).sort((a,b)=>b.score-a.score||(a.meal.id<b.meal.id?-1:a.meal.id>b.meal.id?1:0));
}
function plan(meals,r){const history=[...r.profile.history],used=new Set(r.excluded??[]);return Array.from({length:7},(_,i)=>{const date=add(r.date,i),logged=history.findLast(h=>h.date===date&&h.slot===r.slot);if(logged){const meal=meals.find(m=>m.id===logged.mealId);if(meal)used.add(meal.id);return {date,logged:true,suggestion:meal?{meal,score:0,missing:[],unknown:[],daysSince:null,reasons:[]}:null};}const suggestion=rank(meals,{...r,date,profile:{...r.profile,history},excluded:[...used]})[0]??null;if(suggestion){used.add(suggestion.meal.id);history.push({date,slot:r.slot,mealId:suggestion.meal.id});}return {date,suggestion,logged:false};});}
g.MealEngine={rank,plan,add};if(typeof module!=='undefined')module.exports=g.MealEngine;
})(globalThis);
