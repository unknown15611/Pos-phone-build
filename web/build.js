// Builds index.html from src parts: head.html + js/*.js (sorted by name) + tail.html
const fs = require('fs'), path = require('path');
const dir = __dirname;
const jsDir = path.join(dir, 'js');
const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
let out = fs.readFileSync(path.join(dir, 'head.html'), 'utf8');
for (const f of jsFiles) out += fs.readFileSync(path.join(jsDir, f), 'utf8');
out += fs.readFileSync(path.join(dir, 'tail.html'), 'utf8');
fs.writeFileSync(path.join(dir, 'index.html'), out);
console.log('built index.html', out.length, 'bytes from', jsFiles.length, 'js parts');
