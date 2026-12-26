// Runs every experiment across worker processes and writes one JSON line per run.
'use strict';
const { fork } = require('child_process');
const fs = require('fs');
const path = require('path');
if (process.argv[2] === 'worker') {
  const { runAgent } = require('./agent.js');
  const { list } = require(process.env.EXPS || './experiments.js');
  const exps = list();
  process.on('message', ({ ei, from, to }) => {
    const e = exps[ei]; const lines = [];
    for (let i = from; i < to; i++) {
      const r = runAgent(100000 * (ei + 1) + i, e.cfg);
      r.exp = e.exp; r.name = e.name;
      lines.push(JSON.stringify(r));
    }
    process.send({ ei, lines });
  });
  return;
}
const { list } = require(process.env.EXPS || './experiments.js');
const exps = list();
const outDir = process.argv[2] || 'out';
fs.mkdirSync(outDir, { recursive: true });
const jobs = [];
exps.forEach((e, ei) => { for (let f = 0; f < e.n; f += 250) jobs.push({ ei, from: f, to: Math.min(e.n, f + 250) }); });
const streams = {};
const file = e => path.join(outDir, e.exp + '.jsonl');
for (const e of exps) if (!streams[e.exp]) streams[e.exp] = fs.createWriteStream(file(e));
let active = 0, done = 0; const t0 = Date.now();
const N = 4;
for (let w = 0; w < N; w++) {
  const c = fork(__filename, ['worker']);
  const next = () => { const j = jobs.shift(); if (!j) { c.kill(); return; } c.send(j); };
  c.on('message', ({ ei, lines }) => {
    streams[exps[ei].exp].write(lines.join('\n') + '\n');
    done++; if (done % 20 === 0) console.log('chunks', done, 'elapsed', ((Date.now() - t0) / 1000).toFixed(0) + 's');
    next();
  });
  next();
}
process.on('exit', () => console.log('total', ((Date.now() - t0) / 1000).toFixed(0) + 's'));
