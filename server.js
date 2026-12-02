import http from 'node:http';
import crypto from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, 'data');
const dataFile = path.join(dataDir, 'applications.json');
await mkdir(dataDir, { recursive: true });
try { await readFile(dataFile); } catch { await writeFile(dataFile, JSON.stringify({ applications: [] }, null, 2)); }
const getData = async () => { const d=JSON.parse(await readFile(dataFile,'utf8')); d.applications ||= []; d.tasks ||= []; return d; };
const putData = async d => writeFile(dataFile, JSON.stringify(d,null,2));
const jsonBody = async req => { let raw=''; for await (const chunk of req) raw += chunk; return raw ? JSON.parse(raw) : {}; };
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const send = (status, body, type='application/json; charset=utf-8') => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control':'no-store' }); res.end(body); };
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/contacts' && req.method === 'GET') { const d=await getData(),contacts=d.applications.filter(a=>a.contact||a.email).map(a=>({id:a.id,name:a.contact||'',email:a.email||'',phone:a.contactPhone||'',company:a.company,role:a.role,stage:a.stage}));return send(200,JSON.stringify(contacts)); }
    if (url.pathname === '/api/docs' && req.method === 'GET') { const d=await getData(),docs=d.applications.flatMap(a=>['resume','cover'].filter(k=>a[k]).map(k=>({applicationId:a.id,company:a.company,kind:k,filename:typeof a[k]==='string'?a[k]:a[k].name,document: a[k]})));return send(200,JSON.stringify(docs)); }
    if (url.pathname === '/api/nlp/keywords' && req.method === 'POST') { const {text=''}=await jsonBody(req),lower=text.toLowerCase(),vocabulary=['javascript','typescript','react','node.js','python','sql','aws','azure','gcp','figma','product strategy','data analysis','machine learning','communication','leadership','project management','agile','scrum','user research','prototyping','analytics','experimentation','stakeholder management','cross-functional','rest api','graphql','docker','kubernetes','excel','tableau','salesforce','roadmap','design systems','accessibility','problem solving','collaboration','ownership','testing'];return send(200,JSON.stringify({skills:vocabulary.filter(k=>lower.includes(k))})); }
    if (url.pathname === '/api/import/quick-add' && req.method === 'POST') { const d=await getData(),b=await jsonBody(req);if(!b.company||!b.role)return send(400,JSON.stringify({error:'company and role are required'}));const app={...b,id:crypto.randomUUID(),stage:b.stage||'Applied',appliedDate:b.appliedDate||new Date().toISOString().slice(0,10)};d.applications.unshift(app);await putData(d);return send(201,JSON.stringify(app)); }
    if (req.url === '/api/applications' && req.method === 'GET') return send(200, await readFile(dataFile, 'utf8'));
    if (req.url === '/api/applications' && req.method === 'PUT') {
      let raw=''; for await (const chunk of req) raw += chunk;
      const parsed=JSON.parse(raw); if (!Array.isArray(parsed.applications)) return send(400, JSON.stringify({error:'applications must be an array'}));
      await writeFile(dataFile, JSON.stringify(parsed, null, 2)); return send(200, JSON.stringify({ok:true}));
    }
    if (url.pathname === '/api/applications' && req.method === 'POST') { const d=await getData(),a=await jsonBody(req); if(!a.company||!a.role)return send(400,JSON.stringify({error:'company and role are required'}));a.id ||= crypto.randomUUID();d.applications.unshift(a);await putData(d);return send(201,JSON.stringify(a)); }
    if (url.pathname === '/api/tasks' && req.method === 'GET') return send(200,JSON.stringify((await getData()).tasks));
    if (url.pathname === '/api/tasks' && req.method === 'POST') { const d=await getData(),t=await jsonBody(req);if(!t.title)return send(400,JSON.stringify({error:'title is required'}));t.id ||= crypto.randomUUID();d.tasks.push(t);await putData(d);return send(201,JSON.stringify(t)); }
    if (url.pathname === '/api/reports/summary' && req.method === 'GET') { const d=await getData(),apps=d.applications,stages=['SAVED','APPLIED','OA','SCREEN','TECH','HM','INTERVIEW','OFFER','REJECT','WITHDRAWN','ACCEPTED'],norm=s=>({Applied:'APPLIED',OA:'OA',Interview:'INTERVIEW',Offer:'OFFER',Rejected:'REJECT',Withdrawn:'WITHDRAWN'}[s]||s?.toUpperCase()),funnel=Object.fromEntries(stages.map(s=>[s,apps.filter(a=>norm(a.stage)===s).length])),weekly={};for(const a of apps){const day=new Date(a.appliedDate||a.createdAt||Date.now()),monday=new Date(day);monday.setDate(day.getDate()-((day.getDay()+6)%7));const key=monday.toISOString().slice(0,10);weekly[key]=(weekly[key]||0)+1;}return send(200,JSON.stringify({funnel,perWeek:Object.entries(weekly).sort((a,b)=>a[0].localeCompare(b[0])).slice(-8).map(([week,count])=>({week,count})),total:apps.length})); }
    if (url.pathname === '/api/import/csv' && req.method === 'POST') { const d=await getData(),body=await jsonBody(req),rows=Array.isArray(body.applications)?body.applications:[];for(const a of rows){if(!a.company||!a.role)continue;a.id ||= crypto.randomUUID();a.stage ||= 'Applied';a.appliedDate ||= new Date().toISOString().slice(0,10);d.applications.push(a);}await putData(d);return send(200,JSON.stringify({imported:rows.length})); }
    if (url.pathname === '/api/calendar.ics' && req.method === 'GET') { const d=await getData(),esc=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;'),events=d.tasks.filter(t=>!t.done&&t.due).map(t=>{const stamp=t.due.replaceAll('-','');return `BEGIN:VEVENT\r\nUID:${t.id}@applyboard\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')}\r\nDTSTART;VALUE=DATE:${stamp}\r\nSUMMARY:${esc(t.title)}\r\nDESCRIPTION:${esc(t.company||t.kind||'Job search reminder')}\r\nEND:VEVENT`;});return send(200,`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Applyboard//Job Tracker//EN\r\n${events.join('\r\n')}\r\nEND:VCALENDAR`,'text/calendar; charset=utf-8'); }
    const recordMatch=url.pathname.match(/^\/api\/(applications|tasks)\/([^/]+)$/);
    if(recordMatch){const d=await getData(),collection=recordMatch[1]==='applications'?d.applications:d.tasks,id=decodeURIComponent(recordMatch[2]),i=collection.findIndex(x=>x.id===id);if(i<0)return send(404,JSON.stringify({error:'record not found'}));if(req.method==='GET')return send(200,JSON.stringify(collection[i]));if(req.method==='PATCH'){collection[i]={...collection[i],...await jsonBody(req)};await putData(d);return send(200,JSON.stringify(collection[i]));}if(req.method==='DELETE'){collection.splice(i,1);await putData(d);return send(200,JSON.stringify({ok:true}));}}
    const pathname = decodeURIComponent(url.pathname);
    const requested = pathname === '/' ? '/index.html' : pathname;
    const file = path.resolve(root, `.${requested}`);
    if (!file.startsWith(root + path.sep)) return send(403, 'Forbidden', 'text/plain');
    let body = await readFile(file);
    if (pathname === '/' || pathname === '/index.html') body = Buffer.from(body.toString('utf8').replace('</head>', '<link rel="stylesheet" href="/extra.css"></head>').replace('</body>', '<script src="/features.js"></script></body>'));
    return send(200, body, mime[path.extname(file)] || 'application/octet-stream');
  } catch (err) { send(err.code === 'ENOENT' ? 404 : 500, JSON.stringify({error: err.message})); }
});
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => console.log(`Applyboard running at http://localhost:${port}`));
