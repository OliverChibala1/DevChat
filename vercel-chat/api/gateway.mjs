import {createClient} from '@libsql/client/web';
import {serve} from '../server/handler.mjs';
import {database} from '../server/database.mjs';
import {privateStore} from '../server/private-store.mjs';
import app from '../server/engine.mjs';

let db;
const unavailable=()=>Response.json({error:'DevChat is temporarily unavailable.'},{status:503,headers:{'cache-control':'no-store'}});
export default {
 async fetch(request){
   const url=new URL(request.url);
   if(!url.pathname.startsWith('/api/'))return new Response(null,{status:404});
   const env=process.env;
   if(!env.TURSO_DATABASE_URL||!env.TURSO_AUTH_TOKEN||!env.DEVCHAT_AUTH_PEPPER||env.DEVCHAT_MIGRATION_READY!=='yes'){
     if(url.pathname==='/api/config'&&request.method==='GET')return Response.json({accountsReady:false},{headers:{'cache-control':'no-store'}});
     return unavailable();
   }
   db??=database(createClient({url:env.TURSO_DATABASE_URL.replace(/^libsql:/,'https:'),authToken:env.TURSO_AUTH_TOKEN}));
   const bindings={DB:db,DEVCHAT_SITES_AUTH:'false',DEVCHAT_CALLS:'true'};
   for(const key of ['DEVCHAT_AUTH_PEPPER','DEVCHAT_VAPID_PRIVATE_JWK','DEVCHAT_VAPID_PUBLIC_KEY',
     'DEVCHAT_PUSH_SUBJECT','DEVCHAT_MEDIA_BYTES','DEVCHAT_MEDIA_OBJECTS','DEVCHAT_USER_MEDIA_BYTES',
     'DEVCHAT_VOICE_BYTES','DEVCHAT_VOICE_MS','DEVCHAT_FILE_BYTES','DEVCHAT_TURN_KEY_ID','DEVCHAT_TURN_TOKEN','DEVCHAT_ADMIN_PROFILE_ID',
     'DEVCHAT_EMAIL_FROM','RESEND_API_KEY','TWILIO_API_KEY_SID','TWILIO_API_KEY_SECRET','TWILIO_VERIFY_SERVICE_SID']){
     if(env[key])bindings[key]=env[key];
   }
   if(env.BLOB_READ_WRITE_TOKEN)bindings.CHAT_BLOBS=privateStore(env.BLOB_READ_WRITE_TOKEN);
   return serve(app,bindings,request);
 }
};
