# End-to-end check of the Supabase backend against a LOCAL stack only.
# Usage: supabase start -x logflare,vector,studio,imgproxy,mailpit && python3 scripts/e2e-local.py
# Creates and deletes throwaway users; the keys below are the CLI's public local defaults.
import json, urllib.request, urllib.error, secrets, uuid, sys
API='http://127.0.0.1:54321'
ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
SR='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
def call(method, path, body=None, token=None, key=ANON, extra=None):
    h={'apikey':key,'Content-Type':'application/json'}
    h['Authorization']='Bearer '+(token or key)
    if extra: h.update(extra)
    req=urllib.request.Request(API+path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        r=urllib.request.urlopen(req, timeout=60); t=r.read().decode(); return r.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t=e.read().decode()
        try: return e.code, json.loads(t)
        except: return e.code, t
res=[]
def check(name, ok, detail=''):
    res.append((name, ok)); print(('PASS ' if ok else 'FAIL ')+name+(' :: '+str(detail)[:160] if (detail and not ok) else ''))
def signup():
    em=f"qa-{secrets.token_hex(4)}@example.test"; pw=secrets.token_urlsafe(18)
    s,d=call('POST','/auth/v1/signup',{'email':em,'password':pw})
    return s,d
# two throwaway local users
s,a=signup(); check('signup user A', s==200 and a.get('access_token'), a); ta=a['access_token']; ua=a['user']['id']
s,b=signup(); check('signup user B', s==200 and b.get('access_token'), b); tb=b['access_token']; ub=b['user']['id']
FN='/functions/v1'
# first-time user: profile lookup must be 200/[] (maybeSingle), not a 406
s,d=call('GET','/rest/v1/agro_profiles?select=*&user_id=eq.'+ua,token=ta); check('new-user agro_profiles lookup is empty 200', s==200 and d==[], (s,d))
# onboarding saves the farmer profile (rag-chat context)
s,d=call('POST','/rest/v1/farmer_profiles?on_conflict=user_id',{'user_id':ua,'name':'QA','role':'farmer','region':'Arusha','primary_crops':['Maize'],'farm_size_acres':0,'main_activity':'mazao','has_livestock':False,'has_irrigation':False,'language':'sw'},token=ta,extra={'Prefer':'resolution=merge-duplicates'}); check('onboarding farmer_profiles upsert', s in (200,201,204), (s,d))
# mint-agro-id
s,d=call('POST',FN+'/mint-agro-id',{'docTag':'NIDA'},token=ta); check('mint-agro-id returns id', s==200 and d.get('agroId','').startswith('AGRO-2026-NIDA-'), (s,d)); aid=d.get('agroId')
s,d2=call('POST',FN+'/mint-agro-id',{'docTag':'TIN'},token=ta); check('mint-agro-id idempotent', s==200 and d2.get('agroId')==aid, (s,d2))
s,d=call('POST',FN+'/mint-agro-id',{}); check('mint-agro-id rejects no JWT', s in (401,403), (s,d))
# verify-agro-id public
s,d=call('GET',FN+f'/verify-agro-id?token={aid}'); check('verify-agro-id public, verified, no PII', s==200 and d.get('verified') is True and 'user_id' not in json.dumps(d) and 'name' not in d, (s,d))
s,d=call('GET',FN+'/verify-agro-id?token=NOPE'); check('verify-agro-id unknown -> 404', s==404, (s,d))
# ledger insert + summary reflected in verify
s,d=call('POST','/rest/v1/agro_ledger',{'user_id':ua,'client_id':'c1','entry_date':'2026-10-01T00:00:00Z','category':'sale','amount_tzs':600000,'description':'sale'},token=ta,extra={'Prefer':'return=representation'}); check('agro_ledger insert (own)', s in (200,201), (s,d))
s,d=call('GET',FN+f'/verify-agro-id?token={aid}'); check('verify reflects ledger band', s==200 and d.get('history') and d['history'].get('entryCount')==1 and d['history'].get('netBand')=='healthy', (s,d))
s,d=call('POST','/rest/v1/agro_ledger',{'user_id':ua,'client_id':'c2','entry_date':'2026-10-01T00:00:00Z','category':'sale','amount_tzs':1,'verified':True},token=ta); check('client cannot self-verify a ledger entry', s>=400, (s,d))
# other user cannot insert as A
s,d=call('POST','/rest/v1/agro_ledger',{'user_id':ua,'client_id':'x','entry_date':'2026-10-01T00:00:00Z','category':'sale','amount_tzs':1},token=tb); check('agro_ledger blocks spoofed user_id', s>=400, (s,d))
s,d=call('GET','/rest/v1/agro_ledger?select=id',token=tb); check('user B cannot read A ledger', s==200 and d==[], (s,d))
# submit-verification
s,d=call('POST',FN+'/submit-verification',{'verificationType':'personal','nationalId':'1234'},token=ta); check('submit-verification ok', s==200 and d.get('ok') is True, (s,d))
s,d=call('GET','/rest/v1/verification_requests?select=verification_type,status',token=ta); check('verification request recorded as pending', s==200 and d and d[0]['status']=='pending', (s,d))
s,d=call('POST',FN+'/submit-verification',{'verificationType':'bogus'},token=ta); check('submit-verification rejects bad type', s==400, (s,d))
s,d=call('GET','/rest/v1/agro_profiles?select=verification_status',token=ta); check('agro_profiles now pending', s==200 and d and d[0]['verification_status']=='pending', (s,d))
s,d=call('GET','/rest/v1/verification_requests?select=id,status',token=ta); check('verification_requests readable (own)', s==200 and len(d)==1, (s,d))
# tasks (the hook's real insert shape)
t={'title':'Weed field','title_sw':'Palizi','category':'scouting','priority':'high','status':'pending','due_date':'2026-11-01T00:00:00Z','xp_reward':10,'farm_block':None,'coop_id':None,'synced_offline':False,'assigned_role':'employee'}
s,d=call('POST','/rest/v1/tasks?select=id',t,token=ta,extra={'Prefer':'return=representation'}); check('tasks insert returns id (no user_id sent)', s in (200,201) and d and d[0].get('id'), (s,d)); tid=d[0]['id'] if isinstance(d,list) and d else None
s,d=call('PATCH',f'/rest/v1/tasks?id=eq.{tid}',{'status':'done','completed_at':'2026-10-27T00:00:00Z'},token=ta); check('tasks complete (update)', s in (200,204), (s,d))
s,d=call('GET','/rest/v1/tasks?select=id,status',token=ta); check('tasks select own', s==200 and len(d)==1 and d[0]['status']=='done', (s,d))
s,d=call('GET','/rest/v1/tasks?select=id',token=tb); check('user B cannot see A tasks', s==200 and d==[], (s,d))
s,d=call('PATCH',f'/rest/v1/tasks?id=eq.{tid}',{'status':'cancelled'},token=tb,extra={'Prefer':'return=representation'}); check('user B cannot update A task', s in (200,204) and (d in ([],None,'')), (s,d))
s,d=call('GET','/rest/v1/tasks?select=id'); check('anon cannot read tasks', s in (401,403) or d==[], (s,d))
# offline_sync_logs
s,d=call('POST','/rest/v1/offline_sync_logs',{'sync_id':'s1','event_type':'task_complete','payload':{'a':1},'created_at':'2026-10-27T00:00:00Z'},token=ta); check('offline_sync_logs insert', s in (200,201,204), (s,d))
# farmer_profiles upsert (edit-profile)
s,d=call('POST','/rest/v1/farmer_profiles?on_conflict=user_id',{'user_id':ua,'name':'QA','role':'farmer','region':'Mbeya','primary_crops':['Maize'],'farm_size_acres':3,'language':'sw'},token=ta,extra={'Prefer':'resolution=merge-duplicates,return=representation'}); check('farmer_profiles upsert', s in (200,201), (s,d))
s,d=call('POST','/rest/v1/farmer_profiles?on_conflict=user_id',{'user_id':ua,'name':'Hacked'},token=tb,extra={'Prefer':'resolution=merge-duplicates'}); check('user B cannot overwrite A profile', s>=400, (s,d))
# preferences upsert (notifications hook)
s,d=call('POST','/rest/v1/user_notification_preferences?on_conflict=user_id',{'user_id':ua,'push_token':'ExponentPushToken[test]','allow_push':True},token=ta,extra={'Prefer':'resolution=merge-duplicates,return=representation'}); check('notification preferences upsert', s in (200,201), (s,d))
# market listing
s,d=call('POST','/rest/v1/market_listings',{'seller_id':ua,'crop_name':'Maize','quantity_kg':100,'price_per_kg':900},token=ta); check('market listing insert (own seller)', s in (200,201,204), (s,d))
s,d=call('GET','/rest/v1/market_listings?select=id,crop_name',token=tb); check('market: only real listings (no seeded rows), visible to other user', s==200 and len(d)==1 and d[0]['crop_name']=='Maize', (s,d))
s,d=call('GET','/rest/v1/market_listings?select=id'); check('anon cannot read listings', s in (401,403) or d==[], (s,d))
# notifications: service inserts, user reads/marks read
s,d=call('POST','/rest/v1/user_notifications',{'user_id':ua,'title':'t','body':'b','type':'info','delivery_method':'push'},key=SR); check('service inserts notification', s in (200,201,204), (s,d))
s,d=call('GET','/rest/v1/user_notifications?select=id,body',token=ta); check('user reads own notification (body column)', s==200 and len(d)==1 and d[0]['body']=='b', (s,d))
s,d=call('GET','/rest/v1/user_notifications?select=id',token=tb); check('user B sees none', s==200 and d==[], (s,d))
s,d=call('PATCH','/rest/v1/user_notifications?status=eq.sent',{'status':'read'},token=ta,extra={'Prefer':'return=representation'}); check('user marks notification read', s==200 and len(d)==1, (s,d))
# AI + SMS gating
s,d=call('POST',FN+'/openai-proxy',{'action':'chat','messages':[{'role':'user','content':'hi'}]},token=ta); check('openai-proxy without key -> 503 openai_not_configured', s==503 and d.get('error')=='openai_not_configured', (s,d))
s,d=call('POST',FN+'/rag-chat',{'query':'maize'},token=ta); check('rag-chat without key -> 503', s==503, (s,d))
s,d=call('POST',FN+'/rag-chat',{'query':'maize'},key=ANON); check('rag-chat anon -> 401', s==401, (s,d))
s,d=call('POST',FN+'/sms-send',{'to':'+255700000000','message':'x','event':'price_alert'},token=ta); check('sms-send non-owned number refused', s==403 and d.get('reason')=='recipient_not_owned', (s,d))
s,d=call('POST',FN+'/sms-send',{'to':'+255700000000','message':'x','event':'spam'},token=ta); check('sms-send bad event refused', s==403, (s,d))
# budget RPCs (service role only)
s,d=call('POST','/rest/v1/rpc/claim_ai_call',{'p_user_id':ua,'p_action':'chat','p_max':2},key=SR); check('claim_ai_call 1', s==200 and d is True, (s,d))
s,d=call('POST','/rest/v1/rpc/claim_ai_call',{'p_user_id':ua,'p_action':'chat','p_max':2},key=SR); check('claim_ai_call 2', d is True, (s,d))
s,d=call('POST','/rest/v1/rpc/claim_ai_call',{'p_user_id':ua,'p_action':'chat','p_max':2},key=SR); check('claim_ai_call 3 denied at limit', d is False, (s,d))
s,d=call('POST','/rest/v1/rpc/claim_ai_call',{'p_user_id':ua,'p_action':'chat','p_max':2},token=ta); check('claim_ai_call blocked for signed-in user', s>=400, (s,d))
# process-notifications guard
s,d=call('POST',FN+'/process-notifications',{}); check('process-notifications 401 without secret', s==401, (s,d))
# delete-account cascade
s,d=call('POST',FN+'/delete-account',{},token=ta); check('delete-account ok', s==200 and d.get('ok') is True, (s,d))
s,d=call('GET','/rest/v1/tasks?select=id&user_id=eq.'+ua,key=SR); check('delete-account cascaded tasks', s==200 and d==[], (s,d))
s,d=call('GET','/rest/v1/agro_profiles?select=user_id&user_id=eq.'+ua,key=SR); check('delete-account cascaded profile', s==200 and d==[], (s,d))
s,d=call('GET','/rest/v1/market_listings?select=id&seller_id=eq.'+ua,key=SR); check('delete-account removes the user listings', s==200 and d==[], (s,d))
s,d=call('GET',FN+f'/verify-agro-id?token={aid}'); check('deleted user Agro ID no longer verifies', s==404, (s,d))
call('POST',FN+'/delete-account',{},token=tb)
print(f"\n{sum(1 for _,o in res if o)}/{len(res)} passed")
sys.exit(0 if all(o for _,o in res) else 1)
