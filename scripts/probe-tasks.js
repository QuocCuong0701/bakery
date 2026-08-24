const game = require('../lib/game');

(async () => {
  console.log('=== BakeryRush Probe ===\n');

  console.log('[1] Boot...');
  const boot = await game.boot();
  console.log(`    User: ${boot.user.username} (${boot.user.first_name})`);
  console.log(`    Balance: ${boot.user.balance} CRMB`);
  console.log(`    Onboarded: ${boot.user.onboarded}`);

  console.log('\n[2] Refetch game state...');
  const g = await game.refetch();
  console.log(`    Mode: ${g.mode}`);
  console.log(`    Idle pending: ${(g.idle_pending ?? 0).toFixed(4)} CRMB`);
  console.log(`    Idle rate: ${g.idle_rate_per_hour}/hr`);
  console.log(`    Idle capacity: ${g.idle_capacity}`);
  console.log(`    Idle fill: ${(g.idle_fill_pct ?? 0).toFixed(1)}%`);
  console.log(`    Min collect %: ${g.idle_min_collect_pct}`);
  console.log(`    Collects left: ${g.idle_collects_left}/${g.idle_daily_collects}`);
  console.log(`    Ad extends left: ${g.idle_ad_extends_left}`);
  console.log(`    Balance: ${g.balance}`);

  console.log('\n[3] Tasks...');
  const tasks = await game.getTasks();
  const completed = new Set((tasks.completed || []).map(c => c.task_id));
  console.log(`    Total: ${(tasks.tasks || []).length}`);
  for (const t of (tasks.tasks || [])) {
    const done = completed.has(t.id);
    console.log(`    - [${done ? 'DONE' : 'TODO'}] ${t.title} (${t.kind}) | +${t.reward} CRMB | url: ${t.url || '-'}`);
  }

  console.log('\n[4] Ad providers...');
  const ads = tasks.adsToday ?? 0;
  console.log(`    Ads watched today: ${ads}`);
  console.log(`    Ads by provider: ${JSON.stringify(tasks.adsByProvider || {})}`);

  console.log('\n[5] Claim idle...');
  if ((g.idle_fill_pct ?? 0) >= (g.idle_min_collect_pct ?? 60)) {
    try {
      const claim = await game.claimIdle();
      console.log(`    Collected: ${claim.collected} CRMB`);
      console.log(`    Balance: ${claim.balance}`);
      console.log(`    Started: ${claim.started}`);
    } catch (e) {
      console.log(`    Error: ${e.message.substring(0, 200)}`);
    }
  } else {
    console.log(`    Skip (${(g.idle_fill_pct ?? 0).toFixed(1)}% < ${g.idle_min_collect_pct}%)`);
  }

  console.log('\n=== Done ===');
  process.exit(0);
})().catch(e => {
  console.error('Fatal:', e.message);
  process.exit(1);
});
