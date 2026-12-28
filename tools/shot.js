// 無頭 Edge 截圖：node tools/shot.js 工作.json   工作 = [{out, url, sec, run(每格前執行的 JS), size, after}]
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), PORT = Number(process.env.SHOT_PORT) || 9351, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'dropus-')), sleep = t => new Promise(r => setTimeout(r, t));
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--window-size=1920,1080', '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof, 'about:blank']);
(async () => {
  let page; for (let i = 0; i < 60 && !page; i++) { await sleep(400); try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page'); } catch (e) { } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const wait = {}, logs = new Set();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (wait[d.id]) wait[d.id](d); const t = d.method === 'Runtime.exceptionThrown' ? 'EXC ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text) : d.method === 'Runtime.consoleAPICalled' && /error|warn/.test(d.params.type) ? d.params.type + ' ' + d.params.args.map(a => a.value ?? a.description).join(' ') : ''; if (t && !logs.has(t.slice(0, 200))) { logs.add(t.slice(0, 200)); console.log(t.slice(0, 2500)); } };
  const send = (method, params) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), js = async e => { const d = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (d.result.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text); return d.result.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  for (const j of jobs) {
    const [w, h] = j.size || [1600, 900]; await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'file:///' + path.resolve(__dirname, '..').replace(/\\/g, '/') + '/' + j.url }); const t0 = Date.now(); let ok; for (let i = 0; i < 80 && !ok; i++) { await sleep(250); ok = await js(j.live ? 'document.readyState==="complete"' : 'window.READY===true').catch(() => 0); } if (!ok) { console.log('沒載入', j.url); continue; }
    if (j.live) await sleep(j.live); else await js(`(()=>{ const D=DRTEST; ${j.init || ''}; const n=${Math.round((j.sec || 3) * 60)}; for(let i=0;i<n;i++){ ${j.run || ''}; D.frame(1/60); } D.render(); })()`);
    if (j.eval) console.log(j.out, JSON.stringify(await js(j.eval))); if (j.out) { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92, clip: j.clip ? { x: j.clip[0], y: j.clip[1], width: j.clip[2], height: j.clip[3], scale: 1 } : undefined }); fs.mkdirSync(path.dirname(j.out), { recursive: true }); fs.writeFileSync(j.out, s.result.data, 'base64'); } console.log(j.out, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  }
  await send('Browser.close'); ws.close(); edge.kill(); await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { }
})().catch(e => { console.log('失敗', e.message); edge.kill(); process.exit(1); });
