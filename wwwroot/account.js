'use strict';
const Account=(()=>{
 let config, session, queue=Promise.resolve(), pending=null;
 const el=id=>document.getElementById(id);
 const status=s=>el('syncStatus').textContent=s;
 async function call(path,method='GET',body,token,extra={}){
  const r=await fetch(config.url.replace(/\/$/,'')+path,{method,headers:{apikey:config.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const raw=await r.text(); let data;try{data=JSON.parse(raw)}catch{data=raw}
  if(!r.ok)throw Error(data?.msg||data?.message||data?.error_description||'Request failed ('+r.status+')');return data;
 }
 async function token(){if(Date.now()/1000 < session.expires_at-60)return session.access_token;const next=await call('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh_token});setSession(next);return session.access_token;}
 function setSession(s){session={...s,expires_at:s.expires_at||Date.now()/1000+s.expires_in};}
 function save(profile){if(!session)return;pending=JSON.stringify(profile);status('Saving / جاري الحفظ');queue=queue.catch(()=>{}).then(async()=>{const snapshot=pending;if(!snapshot)return;try{await call('/rest/v1/family_profiles?on_conflict=user_id','POST',{user_id:session.user.id,profile:JSON.parse(snapshot),updated_at:new Date().toISOString()},await token(),{Prefer:'resolution=merge-duplicates,return=minimal'});if(pending===snapshot)pending=null;status(pending?'Saving / جاري الحفظ':'Saved / تم الحفظ');}catch(e){status('Not saved / لم يتم الحفظ — retry');console.error(e);}});}
 window.addEventListener('beforeunload',e=>{if(pending){e.preventDefault();e.returnValue='';}});
 async function start(){
  config=await fetch('/api/auth-config').then(r=>r.json());
  if(!config.url||!config.key){el('main').textContent='Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY on the server.';return new Promise(()=>{});}
  el('nav').hidden=true;el('lang').hidden=true;
  return new Promise(resolve=>{
   el('main').innerHTML=`<div class="card"><h1>ناكل إيه؟ | Family account</h1><p>سجل برقم الهاتف وكلمة مرور / Phone and password</p><form id="accountForm"><label class="field">Phone / الهاتف<input name="phone" type="tel" placeholder="+9665XXXXXXXX" required pattern="\\+[1-9][0-9]{7,14}"></label><label class="field">Password / كلمة المرور<input name="password" type="password" minlength="8" required></label><label class="field">SMS code (if required) / رمز التحقق<input name="code" inputmode="numeric" autocomplete="one-time-code"></label><div class="actions"><button name="action" value="login">دخول / Sign in</button><button name="action" value="register">حساب جديد / Register</button><button name="action" value="verify">Verify SMS</button></div><p id="authMessage" role="status"></p></form></div>`;
   const form=el('accountForm');form.addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const action=e.submitter.value,d=new FormData(form),phone=String(d.get('phone')),password=String(d.get('password'));const buttons=form.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);try{
    const s=action==='verify'?await call('/auth/v1/verify','POST',{phone,token:String(d.get('code')),type:'sms'}):await call(action==='register'?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{phone,password});
    if(!s.access_token){el('authMessage').textContent='Enter the SMS code, then Verify SMS / أدخل رمز التحقق';return;}
    setSession(s);const rows=await call('/rest/v1/family_profiles?select=profile&user_id=eq.'+encodeURIComponent(session.user.id),'GET',undefined,await token());
    el('nav').hidden=false;el('lang').hidden=false;el('signout').hidden=false;el('signout').onclick=async()=>{await queue;if(pending){save(JSON.parse(pending));await queue;if(pending){alert('Save failed. Try again before signing out.');return;}}try{await call('/auth/v1/logout','POST',{},await token());}catch{}session=null;location.reload();};
    el('syncStatus').onclick=()=>{if(pending)save(JSON.parse(pending));};status('Connected / متصل');resolve(rows[0]?.profile||{});
   }catch(err){session=null;el('authMessage').textContent=err.message;}finally{buttons.forEach(b=>b.disabled=false);}});
  });
 }
 return {start,save};
})();
