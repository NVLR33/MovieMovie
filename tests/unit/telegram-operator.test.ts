import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
const config = {
  ...process.env,
  TELEGRAM_MINI_APP_ENABLED: "false",
  TELEGRAM_SOCIAL_ENABLED: "false",
  SITE_URL: "https://moviemovie.test",
  TELEGRAM_BOT_TOKEN: "isolated-operator-token",
  NEXT_PUBLIC_TELEGRAM_BOT_NAME: "isolated_bot",
  TELEGRAM_WEBHOOK_SECRET: "webhook_secret_".repeat(3),
  TELEGRAM_DISPATCH_SECRET: "dispatch_secret_".repeat(3),
};
function run(
  script: string,
  injected: string,
  argv: string[] = [],
  env = config,
) {
  return spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `import assert from 'node:assert/strict';process.argv=['node','script',...${JSON.stringify(argv)}];${injected};await import(${JSON.stringify(`../../scripts/${script}.mjs`)});`,
    ],
    {
      cwd: new URL(".", import.meta.url),
      env,
      encoding: "utf8",
      timeout: 10000,
    },
  );
}
function noSecrets(value: string) {
  for (const secret of [
    config.TELEGRAM_BOT_TOKEN,
    config.TELEGRAM_WEBHOOK_SECRET,
    config.TELEGRAM_DISPATCH_SECRET,
  ])
    assert(!value.includes(secret));
}
test("Telegram setup is network-free unless explicitly applied; invalid config is redacted", () => {
  const r = run(
    "telegram-webhook",
    "globalThis.fetch=()=>{throw new Error('must not call network')}",
  );
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Dry run/);
  noSecrets(r.stdout + r.stderr);
  const invalid = run("telegram-webhook", "", [], {
    ...config,
    SITE_URL: "not a URL PRIVATE_ORIGIN_MARKER",
  });
  assert.notEqual(invalid.status, 0);
  assert(!invalid.stderr.includes("PRIVATE_ORIGIN_MARKER"));
  noSecrets(invalid.stderr);
  const same = run("telegram-webhook", "", [], {
    ...config,
    TELEGRAM_DISPATCH_SECRET: config.TELEGRAM_WEBHOOK_SECRET,
  });
  assert.notEqual(same.status, 0);
  noSecrets(same.stderr);
});
test("explicit setup configures only private commands and secret-authenticated webhook, without dropping updates", () => {
  const r = run(
    "telegram-webhook",
    `let count=0;globalThis.fetch=async(url,options)=>{count++;assert.equal(options.redirect,'error');const b=JSON.parse(options.body);if(String(url).endsWith('/setWebhook')){assert.equal(count,3);assert.equal(b.secret_token,process.env.TELEGRAM_WEBHOOK_SECRET);assert.equal(b.url,'https://moviemovie.test/api/telegram/webhook');assert.equal(b.drop_pending_updates,false);assert.deepEqual(b.allowed_updates,['message','callback_query']);}else{assert(String(url).endsWith('/setMyCommands'));assert.equal(b.scope.type,'all_private_chats');assert(b.commands.some(c=>c.command==='disconnect'));}return Response.json({ok:true});}`,
    ["--apply"],
  );
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /configured/);
  noSecrets(r.stdout + r.stderr);
  const bad = run(
    "telegram-webhook",
    "globalThis.fetch=async()=>{throw new Error(process.env.TELEGRAM_BOT_TOKEN)}",
    ["--apply"],
  );
  assert.notEqual(bad.status, 0);
  noSecrets(bad.stderr);
});
test("scheduler uses POST/Bearer without redirects; logs only counters or a redacted failure", () => {
  const r = run(
    "telegram-dispatch",
    `globalThis.fetch=async(url,options)=>{assert.equal(url,'https://moviemovie.test/api/telegram/dispatch');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.equal(options.headers.authorization,'Bearer '+process.env.TELEGRAM_DISPATCH_SECRET);return Response.json({sent:2,skipped:1,retried:0,deferred:3,queued:1,dailyStatus:'ok',unexpected:'PRIVATE'});}`,
  );
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), {
    sent: 2,
    skipped: 1,
    retried: 0,
    deferred: 3,
    queued: 1,
    dailyStatus: "ok",
    retentionQueued: 0,
  });
  noSecrets(r.stdout + r.stderr);
  const bad = run(
    "telegram-dispatch",
    "globalThis.fetch=async()=>{throw new Error(process.env.TELEGRAM_DISPATCH_SECRET)}",
  );
  assert.equal(bad.status, 1);
  noSecrets(bad.stderr);
});

test("Mini App setup explicitly sets a private HTTPS web_app menu button", () => {
  const r = run(
    "telegram-webhook",
    `let menu=false;globalThis.fetch=async(url,options)=>{const body=JSON.parse(options.body);if(String(url).endsWith('/setChatMenuButton')){menu=true;assert.deepEqual(body.menu_button,{type:'web_app',text:'Кинокарман',web_app:{url:'https://moviemovie.test/telegram'}});}return Response.json({ok:true});};process.on('beforeExit',()=>assert(menu));`,
    ["--apply"],
    { ...config, TELEGRAM_MINI_APP_ENABLED: "true" },
  );
  assert.equal(r.status, 0, r.stderr);
  noSecrets(r.stdout + r.stderr);
});

test("social setup only enables group commands/update types when explicitly configured", () => {
  const r = run(
    "telegram-webhook",
    `let group=false,updates=false;globalThis.fetch=async(url,options)=>{const b=JSON.parse(options.body);if(String(url).endsWith('/setMyCommands')&&b.scope.type==='all_group_chats'){group=true;assert(b.commands.some(c=>c.command==='join'));assert(b.commands.some(c=>c.command==='leave'));}if(String(url).endsWith('/setWebhook')){updates=true;assert(b.allowed_updates.includes('inline_query'));assert(b.allowed_updates.includes('my_chat_member'));}return Response.json({ok:true});};process.on('beforeExit',()=>{assert(group);assert(updates)});`,
    ["--apply"],
    { ...config, TELEGRAM_SOCIAL_ENABLED: "true" },
  );
  assert.equal(r.status, 0, r.stderr);
  noSecrets(r.stdout + r.stderr);
});
test("read-only diagnostics are opt-in, redact provider payloads, and never claim scheduler verification", () => {
  const dry = run(
    "telegram-check",
    "globalThis.fetch=()=>{throw new Error('network forbidden')}",
  );
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /Dry run/);
  const live = run(
    "telegram-check",
    `globalThis.fetch=async(url,options)=>{assert.equal(options.redirect,'error');if(String(url).endsWith('/getMe'))return Response.json({ok:true,result:{username:'isolated_bot',can_join_groups:true,supports_inline_queries:true,private:'DO_NOT_LOG'}});assert(String(url).endsWith('/getWebhookInfo'));return Response.json({ok:true,result:{url:'https://moviemovie.test/api/telegram/webhook',pending_update_count:0,allowed_updates:['inline_query','my_chat_member'],last_error_message:'DO_NOT_LOG'}});}`,
    ["--live"],
  );
  assert.equal(live.status, 0, live.stderr);
  const result = JSON.parse(live.stdout);
  assert.equal(result.botMatches, true);
  assert.equal(result.webhookMatches, true);
  assert.equal(result.inlineEnabled, true);
  assert.equal(result.schedulerVerified, false);
  assert(!live.stdout.includes("DO_NOT_LOG"));
  noSecrets(live.stdout + live.stderr);
});
