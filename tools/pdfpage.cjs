// Extract one page of a docs/ wireframe PDF as a JPEG, so its marks, colors
// and layout can be seen. Every page is one full-page JPEG with an invisible
// text layer, so text extraction alone loses dots, dashes and colors.
//
// Usage: node tools/pdfpage.cjs <pdf> <pageNo> <outPrefix>
// Writes <outPrefix> (the page's content stream) and <outPrefix>.jpg.
// Plain Node, no dependencies. A dev tool only: nothing in src/ imports it.
const fs = require('fs'), zlib = require('zlib');
const buf = fs.readFileSync(process.argv[2]);
const s = buf.toString('latin1');
// collect objects
const objs = {};
const re = /(\d+) 0 obj([\s\S]*?)endobj/g; let m;
while ((m = re.exec(s))) objs[m[1]] = { body: m[2], start: m.index + m[0].indexOf(m[2]) };
const streamOf = (id) => {
  const o = objs[id]; const i = o.body.indexOf('stream'); if (i < 0) return null;
  let st = o.start + i + 6; if (s[st] === '\r') st++; if (s[st] === '\n') st++;
  const end = s.indexOf('endstream', st);
  let data = buf.subarray(st, end);
  if (/FlateDecode/.test(o.body.slice(0, i))) { try { data = zlib.inflateSync(data); } catch (e) { data = zlib.inflateRawSync(data.subarray(2)); } }
  return data.toString('latin1');
};
// pages in order via /Type /Page
const pages = Object.entries(objs).filter(([, o]) => /\/Type\s*\/Page[^s]/.test(o.body));
console.log('pages', pages.length);
const want = Number(process.argv[3]);
// order: find Pages Kids
const kidsObj = Object.values(objs).find((o) => /\/Type\s*\/Pages/.test(o.body) && /\/Kids/.test(o.body));
const kids = [...kidsObj.body.match(/\/Kids\s*\[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)].map((x) => x[1]);
const page = objs[kids[want - 1]].body;
const cont = page.match(/\/Contents\s*(\[[^\]]*\]|\d+ 0 R)/)[1];
const ids = [...cont.matchAll(/(\d+) 0 R/g)].map((x) => x[1]);
fs.writeFileSync(process.argv[4], ids.map(streamOf).join('\n'));
console.log('kids', kids.length, 'content ids', ids);
const res = page.match(/\/Im0\s+(\d+) 0 R/) || (() => { const r = page.match(/\/Resources\s+(\d+) 0 R/); return r && objs[r[1]].body.match(/\/Im0\s+(\d+) 0 R/); })();
const imId = res[1]; const im = objs[imId]; const hdr = im.body.slice(0, im.body.indexOf('stream'));
console.log('image', imId, hdr.replace(/\s+/g, ' ').slice(0, 300));
const i = im.body.indexOf('stream'); let st = im.start + i + 6; if (s[st] === '\r') st++; if (s[st] === '\n') st++;
const end = s.indexOf('endstream', st);
fs.writeFileSync(process.argv[4] + (/DCTDecode/.test(hdr) ? '.jpg' : '.raw'), buf.subarray(st, end));
