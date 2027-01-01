// בדיקת קצה לקצה בדפדפן אוטומטי, עם המספר המדומה (?mock=1)
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const URL = process.argv[2] || 'http://localhost:4173/?mock=1';
const EXE = process.env.CHROME || '/tmp/browsers/chrome-headless-shell-linux64/chrome-headless-shell';
const shot = async (p, n) => { await p.waitForTimeout(900); return p.screenshot({ path: `${__dirname}/screens/${n}.png`, fullPage: false }); };
(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'he-IL' });
  const errors = [];
  p.on('console', (m) => m.type() === 'error' && !/fonts\.g/.test(m.text()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('dialog', (d) => d.accept());
  await p.goto(URL);
  await p.waitForSelector('text=שבילי האגדה');
  await shot(p, '01-home');
  await p.click('text=הרפתקה חדשה');
  await p.click('text=צייד הצללים');
  await p.click('text=אפל');
  await p.fill('#hero-name', 'ליאור');
  await shot(p, '02-new');
  await p.click('text=לצאת להרפתקה');
  await p.waitForSelector('article', { timeout: 10000 });
  await p.waitForSelector('footer button:has-text("לשאול")');
  await shot(p, '03-opening');
  let combats = 0, turns = 0, rounds = 0;
  for (let i = 0; i < 160; i++) {
    await p.waitForTimeout(150);
    if (await p.$('text=סוף ההרפתקה')) { await shot(p, '14-end'); console.log('ENDED at turn', turns); break; }
    const lvl = await p.$('text=/עלית לרמה/');
    if (lvl && await p.$('.fixed .card button')) { await shot(p, '07-levelup'); await p.click('.fixed .card button >> nth=0'); continue; }
    if (await p.$('text=⚔ התקפה')) {
      if (rounds === 0) { combats++; await shot(p, '05-combat'); }
      rounds++;
      if (rounds === 2) { await p.fill('input[aria-label="פעולה חופשית בקרב"]', 'להפיל עליו את הנברשת'); await p.click('footer form button'); }
      else if (rounds === 3) { await p.click('text=✨ כוח'); await p.click('footer .card >> nth=1'); }
      else await p.click('text=⚔ התקפה');
      await p.waitForFunction(() => !document.querySelector('[role=status]'), null, { timeout: 10000 });
      continue;
    }
    rounds = 0;
    if (turns === 1) {
      await p.fill('input[aria-label="פעולה חופשית"]', 'לבדוק את המזח בשקט');
      await p.click('footer form button');
    } else {
      const btns = await p.$$('footer button.card');
      if (!btns.length) { console.log('no choices at turn', turns, (await p.textContent('footer')||'').slice(0,200)); const cont = await p.$('text=להמשיך את הסיפור'); if (cont) { await cont.click(); continue; } break; }
      await btns[turns % btns.length].click();
    }
    turns++;
    await p.waitForFunction(() => !document.querySelector('[role=status]'), null, { timeout: 10000 });
    if (turns === 2) await shot(p, '04-after-roll');
  }
  await p.waitForTimeout(700); await shot(p, "08-state");
  await p.click('text=🎒 ציוד'); await shot(p, '09-bag');
  await p.click('.fixed .grid button:has-text("דמות")'); await shot(p, '10-hero');
  await p.click('.fixed .grid button:has-text("יומן")'); await shot(p, '11-journal');
  await p.mouse.click(5, 5);
  // שמירה: טעינה מחדש והמשך
  const turnBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('legend.slot.' + (localStorage.getItem('legend.activeSlot') || 0))).story.turn);
  await p.reload();
  await p.waitForSelector('text=/להמשיך:|הרפתקה חדשה/');
  await shot(p, '12-home-after');
  const cont = await p.$('text=/להמשיך:/');
  if (cont) { await cont.click(); await p.waitForSelector('article'); }
  const turnAfter = await p.evaluate(() => JSON.parse(localStorage.getItem('legend.slot.' + (localStorage.getItem('legend.activeSlot') || 0))).story.turn);
  if (await p.$('text=☰')) await p.click('text=☰');
  await p.click('text=הגדרות וגיבוי'); await shot(p, '13-settings');
  console.log(JSON.stringify({ turns, combats, turnBefore, turnAfter, ended: !!(await p.$("text=סוף ההרפתקה")), errors }, null, 1));
  await b.close();
})().catch((e) => { console.error('E2E FAIL', e); process.exit(1); });
