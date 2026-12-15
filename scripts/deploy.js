#!/usr/bin/env node
// Deploys this repo to the Google Apps Script web app with clasp.
// Settings come from environment variables, or from deploy.local.json (not committed):
//   WIT_SCRIPT_ID      Apps Script project id (Project Settings > IDs)
//   WIT_DEPLOYMENT_ID  web app deployment id (the part between /s/ and /exec in the URL)
//   WIT_SHEET_ID       optional: Google Sheet id the script saves into
// Usage: node scripts/deploy.js            push code and update the live deployment
//        node scripts/deploy.js --push-only  push code without touching the deployment
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const root = path.join(__dirname, '..'), build = path.join(root, 'build');
let local = {};
try { local = JSON.parse(fs.readFileSync(path.join(root, 'deploy.local.json'), 'utf8')); } catch (e) {}
const cfg = k => process.env['WIT_' + k] || local[k] || '';
const scriptId = cfg('SCRIPT_ID'), deploymentId = cfg('DEPLOYMENT_ID'), sheetId = cfg('SHEET_ID');
if (!scriptId) { console.error('Missing WIT_SCRIPT_ID (or SCRIPT_ID in deploy.local.json).'); process.exit(1); }
const idOk = v => /^[A-Za-z0-9_-]{20,}$/.test(v);
if (!idOk(scriptId) || (deploymentId && !idOk(deploymentId)) || (sheetId && !idOk(sheetId))) { console.error('An id has unexpected characters.'); process.exit(1); }

fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build);
fs.copyFileSync(path.join(root, 'apps-script', 'Code.gs'), path.join(build, 'Code.gs'));
fs.copyFileSync(path.join(root, 'apps-script', 'appsscript.json'), path.join(build, 'appsscript.json'));
fs.copyFileSync(path.join(root, 'index.html'), path.join(build, 'Index.html'));
fs.writeFileSync(path.join(build, 'Settings.gs'), '// Written by scripts/deploy.js\nvar DEFAULT_SHEET_ID = ' + JSON.stringify(sheetId) + ';\n');
fs.writeFileSync(path.join(root, '.clasp.json'), JSON.stringify({ scriptId, rootDir: 'build', scriptExtensions: ['.js', '.gs'], htmlExtensions: ['.html'], jsonExtensions: ['.json'] }, null, 2));

const run = c => { console.log('> ' + c); return execSync(c, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }).toString(); };
console.log(run('clasp push -f'));
if (process.argv.includes('--push-only') || !deploymentId) { console.log(deploymentId ? 'Pushed. Deployment left as it was.' : 'Pushed. No WIT_DEPLOYMENT_ID, so the live deployment was not updated.'); process.exit(0); }
let sha = ''; try { sha = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch (e) {}
const desc = 'Walk-in tracker ' + (sha || new Date().toISOString().slice(0, 16));
const out = run('clasp create-version "' + desc + '"');
const m = out.match(/version\s+(\d+)/i);
if (!m) { console.error('Could not read the new version number from clasp:\n' + out); process.exit(1); }
console.log(run('clasp update-deployment ' + deploymentId + ' -V ' + m[1] + ' -d "' + desc + '"'));
console.log('Live deployment updated to version ' + m[1] + '.');
