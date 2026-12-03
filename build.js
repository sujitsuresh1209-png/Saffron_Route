// Builds dist/index.html (standalone file) and dist/artifact.html (page body for hosting).
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');

const engine = src('engine.js');
const APP_FILES = ['app-core.js', 'geo.js', 'gmaps.js', 'app-charts.js', 'app-map.js', 'app-area.js', 'app-plan.js', 'app-dispatch.js', 'app-challenge.js', 'app-analyze.js', 'app-learn.js', 'app-main.js'];
const app = APP_FILES.map(src).join('\n');
for (const [name, code] of [['engine', engine], ['app', app]]) {
  if (/<\/script/i.test(code)) throw new Error(name + ' contains a closing script tag');
}
const body = src('template.html')
  .replace('/*CSS*/', () => src('styles.css'))
  .replace('/*ENGINE*/', () => engine)
  .replace('/*APP*/', () => app);

fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'artifact.html'), body);
const split = body.indexOf('<div class="shell">');
const full = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="SaffronRoute: plan delivery routes on real streets with AI.">
${body.slice(0, split)}</head>
<body>
${body.slice(split)}</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), full);
fs.writeFileSync(path.join(__dirname, 'dist', '_app-check.js'), engine + '\n' + app);
console.log('built', (full.length / 1024).toFixed(0) + ' KB');
