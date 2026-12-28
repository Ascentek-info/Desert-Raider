// 輸出放上網站的版本：node tools/web.js 目的資料夾（只覆蓋遊戲自己的檔案，檔名後面加版本碼，更新後不會讀到舊快取）
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.resolve(__dirname, '..'), to = path.resolve(process.argv[2]);
const list = ['index.html', 'game.html', 'game.css', ...['src', 'lib', 'assets'].flatMap(d => fs.readdirSync(path.join(root, d)).map(f => d + '/' + f))], hash = crypto.createHash('sha1');
for (const f of list) hash.update(fs.readFileSync(path.join(root, f))); const v = hash.digest('hex').slice(0, 8);
for (const f of list) { const out = path.join(to, f); fs.mkdirSync(path.dirname(out), { recursive: true }); let b = fs.readFileSync(path.join(root, f)); if (f === 'game.html') b = b.toString().replace(/(src|href)="((?:src|lib)\/[^"]+|game\.css)"/g, `$1="$2?v=${v}"`); fs.writeFileSync(out, b); }
console.log(list.length + ' 個檔案，版本 ' + v);
