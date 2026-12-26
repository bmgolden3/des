// SPDX-License-Identifier: Apache-2.0
// Bundle the offline HTML using only Node's standard library.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'\n</style>')
  .replace(/<script src="(geometry|app)\.js"><\/script>/g,(_,name)=>'<script>\n'+read(name+'.js')+'\n</script>');
const notice = '<!-- Plot Ledger 0.1.0\n'+read('LICENSE').replaceAll('--','- -')+'\n-->';
fs.writeFileSync(process.argv[2] || 'PlotLedger.html',html+'\n'+notice+'\n');
