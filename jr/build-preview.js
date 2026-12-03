'use strict';
// Inline everything into one self-contained preview page (private Artifact).
const fs = require('node:fs');
const path = require('node:path');
const r = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const out = process.argv[2] || path.join(__dirname, 'dist', 'strata-brain-jr-preview.html');
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Strata Brain Jr</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Plus+Jakarta+Sans:wght@400;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<style>${r('public/app.css')}</style></head>
<body><div id="app"></div>
<script>${r('core.js').replace(/<\/script/gi, '<\\/script')}</script>
<script>${r('testcases.js').replace(/<\/script/gi, '<\\/script')}</script>
<script>${r('public/preview.js')}</script>
<script>${r('public/app.js')}</script>
</body></html>`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('wrote ' + out + ' (' + html.length + ' bytes)');
