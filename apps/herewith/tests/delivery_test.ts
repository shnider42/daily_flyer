// Run with deno test. No provider calls, test keys only.
import assert from "node:assert/strict";
import {generateKeys, parseSubscription, dryPush, pushUrl, deliver, mailConfig, type Config} from "../backend/delivery.ts";
const vapid=await generateKeys();
Deno.test("production Web Push library builds an encrypted notification without a real device",async()=>{
  assert.equal(await dryPush({vapid}),true);
  await assert.rejects(()=>parseSubscription({endpoint:"https://web.push.apple.com/example",keys:{auth:"invalid"}}));
  for(const host of ["https://web.push.apple.com/example","https://fcm.googleapis.com/fcm/send/demo","https://updates.push.services.mozilla.com/wpush/v2/x"])assert.equal(pushUrl(host),host);
  for(const host of ["https://example.org/test","https://fcm.googleapis.com/","http://web.push.apple.com/test","https://web.push.apple.com:444/test"])assert.throws(()=>pushUrl(host));
});
Deno.test("missing or test-only sender cannot enable email",()=>{
  assert.equal(mailConfig(()=>undefined),undefined);
  assert.equal(mailConfig(k=>k==="HEREWITH_EMAIL_FROM"?"demo@resend.dev":"fake"),undefined);
});
Deno.test("both mail adapters send only generic content to the server-resolved address",async()=>{
  for(const provider of ["resend","brevo"] as const){
    const config:Config={vapid,mail:{provider,from:"alerts@example.com",key:"test-only"}};
    const result=await deliver(config,{channel:"email",email:"example@example.org"},crypto.randomUUID(),false,async(url,init)=>{
      assert.equal(new URL(String(url)).hostname,provider==="resend"?"api.resend.com":"api.brevo.com");
      assert.equal(init?.redirect,"error");
      const body=JSON.parse(String(init?.body));
      assert.deepEqual(body.to,provider==="resend"?["example@example.org"]:[{email:"example@example.org"}]);
      assert.match(body.text||body.textContent,/onrender\.com\/#alerts/);
      assert.doesNotMatch(String(init?.body),/Rose|Anna|breakfast|test-only|pair_id/);
      return new Response(null,{status:201});
    });
    assert.equal(result,"sent");
    for(const [status,expected] of [[403,"failed"],[429,"retry"],[502,"retry"]] as const){
      assert.equal(await deliver(config,{channel:"email",email:"example@example.org"},"test",false,async()=>new Response(null,{status})),expected);
    }
  }
});
