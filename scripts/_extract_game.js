// 從 outputs/governor_game.html 擷取牌庫與結局（單一正本），輸出 JSON
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const grab = (re) => { const m = html.match(re); if (!m) throw new Error('找不到區塊 ' + re); return m[1]; };
const deck = new Function('return ' + grab(/const DECK = (\[[\s\S]*?\n\]);/))();
const endings = new Function('return ' + grab(/const ENDINGS=(\{[\s\S]*?\n\});/))();
const srcs = grab(/<div id="srcs">([\s\S]*?)<\/div>/).replace(/<[^>]+>/g, '');
const brief = grab(/<div class="brief">([\s\S]*?)<\/div>/);
const warn = grab(/<div class="warn">([\s\S]*?)<\/div>/);
process.stdout.write(JSON.stringify({ deck, endings, sources: srcs, brief, warn }));
