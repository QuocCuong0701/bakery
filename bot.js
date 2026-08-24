const game = require('./lib/game');
const config = require('./config');
const { sleep, rand } = require('./lib/utils');

function fmtTime(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function refreshInitData() {
  const { refreshInitData: refresh } = require('./lib/webview');
  console.log('[~] Refreshing initData via Telegram...');
  await refresh();
  console.log('[+] initData refreshed');
}

async function ensureFreshInitData() {
  const fs = require('fs');
  const file = config.initDataFile;
  if (!fs.existsSync(file)) { await refreshInitData(); return; }
  const age = (Date.now() - fs.statSync(file).mtimeMs) / 1000;
  if (age > 3500) {
    console.log(`[~] initData old (${Math.round(age / 3600)}h) — refreshing...`);
    await refreshInitData();
  }
}

function shouldCollect(gameState) {
  if (!gameState) return false;
  const fillPct = gameState.idle_fill_pct ?? 0;
  const minPct = gameState.idle_min_collect_pct ?? 60;
  const collectsLeft = gameState.idle_collects_left ?? 0;
  return fillPct >= minPct && collectsLeft > 0;
}

function getWaitTime(gameState) {
  if (!gameState) return 30 * 60;
  const rate = gameState.idle_rate_per_hour ?? 10;
  const capacity = gameState.idle_capacity ?? 10;
  const current = gameState.idle_pending ?? 0;
  const minPct = gameState.idle_min_collect_pct ?? 60;
  const targetPct = 80;
  const target = capacity * (targetPct / 100);
  const needed = Math.max(0, target - current);
  const secsToTarget = (needed / rate) * 3600;
  return Math.min(Math.max(secsToTarget, 60), 4 * 3600);
}

async function doTasks() {
  try {
    const tasks = await game.getTasks();
    const done = new Set((tasks.completed || []).map(c => c.task_id));
    const pending = (tasks.tasks || []).filter(t => !done.has(t.id));
    if (pending.length === 0) {
      console.log('[i] All tasks completed.');
      return;
    }
    console.log(`[~] ${pending.length} tasks available:`);
    for (const t of pending) {
      console.log(`  - ${t.title} | +${t.reward} CRMB`);
      try {
        if (t.url && t.kind === 'social') {
          const ch = game.extractChannelFromUrl(t.url);
          if (ch) {
            console.log(`    -> joining @${ch}...`);
            await game.joinChannel(ch);
            await sleep(rand(2000, 4000));
          }
        }
        const claim = await game.claimTask(t.id, t.is_global);
        console.log(`    -> claimed +${claim.reward ?? t.reward} CRMB`);
      } catch (e) {
        console.log(`    -> error: ${e.message.substring(0, 100)}`);
      }
      await sleep(rand(3000, 8000));
    }
  } catch (e) {
    console.log('[-] Task error:', e.message.substring(0, 100));
  }
}

async function doCollect() {
  try {
    const claim = await game.claimIdle();
    if (claim.collected > 0) {
      console.log(`[+] Collected ${claim.collected} CRMB | balance: ${claim.balance}`);
    } else if (claim.started) {
      console.log('[+] New cycle started (nothing to collect yet)');
    }
    return claim;
  } catch (e) {
    console.log('[-] Collect error:', e.message.substring(0, 100));
    return null;
  }
}

async function runCycle(cycleNum) {
  console.log(`\n--- Cycle ${cycleNum} @ ${new Date().toLocaleString()} ---`);

  await ensureFreshInitData();
  await game.boot();
  const u = game.getUser();
  console.log(`[i] User: ${u.username} | balance: ${u.balance} CRMB`);

  const g = await game.refetch();
  const pending = g.idle_pending ?? 0;
  const fillPct = (g.idle_fill_pct ?? 0).toFixed(1);
  const collectsLeft = g.idle_collects_left ?? 0;
  console.log(`[i] Idle: ${pending.toFixed(2)} CRMB (${fillPct}%) | collects: ${collectsLeft}/${g.idle_daily_collects}`);

  if (shouldCollect(g)) {
    console.log('[~] Idle ready — collecting...');
    await doCollect();
    await sleep(rand(1000, 3000));
    await doTasks();
  } else {
    const waitSecs = getWaitTime(g);
    console.log(`[~] Not ready (${fillPct}% < ${g.idle_min_collect_pct}%) — next check in ${fmtTime(waitSecs)}`);
    await sleep(rand(1000, 3000));
    await doTasks();
    return waitSecs;
  }

  const updated = await game.refetch();
  return getWaitTime(updated);
}

(async () => {
  console.log('=== BakeryRush Auto Bot ===');
  console.log(`Token: CRMB | Rate: 10/hr | Cycle: 1h | Min collect: 60%`);
  let cycle = 0;
  while (true) {
    cycle++;
    try {
      let waitSecs = await runCycle(cycle);
      const jitter = rand(-30, 60);
      waitSecs = Math.max(60, waitSecs + jitter);
      console.log(`[=] Next cycle in ${fmtTime(waitSecs)}`);
      await sleep(waitSecs * 1000);
    } catch (e) {
      console.error('[-] Cycle error:', e.message);
      console.log('[=] Retrying in 5 min...');
      await sleep(5 * 60 * 1000);
    }
  }
})().catch(e => {
  console.error('[-] Fatal:', e.message);
  process.exit(1);
});
