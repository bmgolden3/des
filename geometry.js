// SPDX-License-Identifier: Apache-2.0
// Pure functions shared by the offline page and the Node test suite.
'use strict';
const PlotLedger = (() => {
  const scale = Object.freeze({m: 1, mm: 0.001, cm: 0.01, ft: 0.3048, in: 0.0254});
  const maxPoints = 500;
  const eps = 1e-6; // one micrometre in the local plane
  const fail = message => { throw new Error(message); };
  function numeric(value, field) {
    const token = String(value).trim();
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(token) ||
        !Number.isFinite(Number(token))) fail('Check ' + field + '. Use decimal numbers only.');
    return Number(token);
  }

  function readRows(input) {
    if (input.length > 100000) fail('Paste a single boundary with at most 500 vertices.');
    const points = [];
    const rows = input.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
    let header = false;
    rows.forEach((raw, i) => {
      const line = raw.trim();
      if (!line) return;
      const parts = line.split(/[,;\t]/.test(line) ? /[,;\t]/ : /\s+/).map(s => s.trim());
      if (parts.length !== 2) fail('Row ' + (i + 1) + ' needs exactly two coordinates, X and Y.');
      if (!points.length && !header && /^(x|easting)$/i.test(parts[0]) && /^(y|northing)$/i.test(parts[1])) {
        header = true;
        return;
      }
      points.push(parts.map(p => numeric(p, 'row ' + (i + 1))));
    });
    return points;
  }

  const distance = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1]);
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
  function side(a,b,p) {
    const d = cross(a,b,p);
    return Math.abs(d) <= eps * distance(a,b) ? 0 : Math.sign(d);
  }
  function between(a,b,p) {
    return a.every((v,k) => p[k] >= Math.min(v,b[k])-eps && p[k] <= Math.max(v,b[k])+eps);
  }
  function intersects(a,b,c,d) {
    const s = side(a,b,c), t = side(a,b,d), u = side(c,d,a), v = side(c,d,b);
    return (s*t < 0 && u*v < 0) || (!s && between(a,b,c)) || (!t && between(a,b,d)) ||
           (!u && between(c,d,a)) || (!v && between(c,d,b));
  }

  function measure(rows, unit='m') {
    if (!Object.hasOwn(scale, unit)) fail('Select the coordinate unit.');
    if (!Array.isArray(rows) || rows.length > maxPoints+1) fail('Use at most 500 vertices.');
    const points = rows.map((p,i) => {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))
        fail('Invalid coordinates at point ' + (i+1) + '.');
      const xy = p.map(v => v * scale[unit]);
      if (xy.some(v => Math.abs(v) > 1e8)) fail('Check coordinate units or use a local origin.');
      return xy;
    });
    if (points.length > 1 && points.at(-1).every((v,i) => v === points[0][i])) points.pop();
    const n = points.length;
    if (n < 3 || n > maxPoints) fail('Enter 3 to 500 distinct corners in perimeter order.');
    for (let i=0; i<n; i++) {
      for (let j=0; j<i; j++) {
        if (distance(points[i],points[j]) < eps) fail('Points ' + (j+1) + ' and ' + (i+1) + ' coincide.');
      }
    }
    let twiceArea = 0, perimeter = 0;
    const edges = [];
    for (let i=0; i<n; i++) {
      const a = points[i], b = points[(i+1)%n], c = points[(i+2)%n];
      if (!side(a,b,c) && (between(a,b,c) || between(b,c,a)))
        fail('The boundary doubles back at point ' + ((i+1)%n+1) + '.');
      for (let j=i+2; j<n; j++) {
        if (i === 0 && j === n-1) continue;
        if (intersects(a,b,points[j],points[(j+1)%n]))
          fail('Edges starting at ' + (i+1) + ' and ' + (j+1) + ' cross or touch.');
      }
      const length = distance(a,b);
      const azimuth = (Math.atan2(b[0]-a[0], b[1]-a[1])*180/Math.PI + 360) % 360;
      edges.push({from:i+1, to:(i+1)%n+1, length, azimuth});
      perimeter += length;
      // Translate before accumulating to avoid cancellation with large survey coordinates.
      twiceArea += cross(points[0],a,b);
    }
    if (Math.abs(twiceArea) <= eps*perimeter) fail('The polygon is flat or too narrow to measure.');
    return {points, edges, area:Math.abs(twiceArea)/2, perimeter,
      winding:twiceArea < 0 ? 'Clockwise' : 'Counterclockwise'};
  }

  function scenario(plot, deduction, fsi, basis) {
    deduction = numeric(deduction, 'deduction');
    fsi = numeric(fsi, 'FSI');
    if (deduction < 0 || deduction > 100) fail('Deduction must be from 0 to 100%.');
    if (fsi < 0 || fsi > 100) fail('Enter an FSI between 0 and 100.');
    if (!['gross','net'].includes(basis)) fail('Select gross or net area.');
    const removed = plot.area * (deduction/100);
    const net = plot.area - removed;
    return {removed,net, floor:(basis==='gross' ? plot.area : net)*fsi};
  }

  // Coordinates are always exported in metres. Input text is never copied into exports.
  const dec = value => String(Number(value.toFixed(9)));
  const xyCSV = plot => 'X,Y\n' + plot.points.map(p => p.map(dec).join(',')).join('\n') + '\n';
  function schedule(plot) {
    return 'From,To,X_m,Y_m,Length_m,Azimuth_deg\n' + plot.edges.map((e,i) =>
      [e.from,e.to,...plot.points[i].map(dec),dec(e.length),Number(e.azimuth.toFixed(7))%360].join(',')
    ).join('\n') + '\n';
  }
  function dxf(plot) {
    const tags = [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,6,0,'ENDSEC',
      0,'SECTION',2,'ENTITIES',0,'LWPOLYLINE',5,'100',100,'AcDbEntity',8,'0',100,'AcDbPolyline',
      90,plot.points.length,70,1];
    for (const [x,y] of plot.points) tags.push(10,dec(x),20,dec(y));
    return tags.concat([0,'ENDSEC',0,'EOF','']).join('\r\n');
  }

  function readDXF(input) {
    if (input.length > 5000000 || input.includes('\0')) fail('Use a text DXF of 5 MB or less.');
    const lines = input.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/);
    if (lines.length % 2 || lines.length > 600000) fail('Invalid or oversized DXF group list.');
    const rings = [], rejected = [];
    let section = '', current = '', tags = [], units = null, ended = false, pending = false;
    function finish() {
      if (current !== 'LWPOLYLINE' || section !== 'ENTITIES') return;
      if (rings.length + rejected.length >= 500) fail('Isolate the boundary layer before import.');
      const values = k => tags.filter(t=>t[0]===k).map(t=>t[1]);
      const val = (k,def=0) => numeric(values(k)[0] ?? def,'DXF group ' + k);
      const layer = (values(8)[0] || '0').slice(0,80);
      try {
        if (val(67)!==0 || (values(410).length && !/^model$/i.test(values(410)[0])))
          fail('paper space');
        if (![1,129].includes(val(70))) fail('open or unsupported polyline');
        if (val(210)!==0 || val(220)!==0 || val(230,1)!==1) fail('nonstandard normal');
        if (values(42).some(v => numeric(v,'bulge')!==0)) fail('curved edge');
        if ([40,41,43].some(k => values(k).some(v => numeric(v,'width')!==0))) fail('nonzero width');
        const points = [];
        for (const [code,value] of tags) {
          if (code===10) points.push([numeric(value,'DXF X')]);
          if (code===20) {
            if (points.at(-1)?.length!==1) fail('unpaired coordinate');
            points.at(-1).push(numeric(value,'DXF Y'));
          }
        }
        if (points.length!==val(90) || points.some(p=>p.length!==2)) fail('incomplete vertex data');
        if (points.length>501 || points.length<3) fail('vertex count outside range');
        rings.push({layer,points});
      } catch (e) { rejected.push(layer + ' (' + e.message + ')'); }
    }
    for (let i=0; i<lines.length; i+=2) {
      const code=numeric(lines[i],'DXF code'), value=lines[i+1].trim();
      if (!Number.isInteger(code)) fail('Invalid DXF group code.');
      if (code===999) continue;
      if (ended) fail('Unexpected data after DXF end.');
      if (code===0) {
        finish();
        current=value; tags=[]; pending=false;
        if (value==='ENDSEC') section='';
        if (value==='EOF') { if (section) fail('DXF section is incomplete.'); ended=true; }
      } else if (current==='SECTION' && code===2 && !section) section=value;
      else if (section==='HEADER' && code===9) pending=value==='$INSUNITS';
      else if (pending && code===70) { units=numeric(value,'insertion units'); pending=false; }
      else if (section==='ENTITIES' && current==='LWPOLYLINE') tags.push([code,value]);
    }
    if (!ended) fail('Missing DXF end marker.');
    if (!rings.length) fail('No supported closed LWPOLYLINE found. ' + (rejected[0] || 'Export a straight 2D outline.'));
    return {rings, rejected, unit:({1:'in',2:'ft',4:'mm',5:'cm',6:'m'})[units] || ''};
  }
  return {readRows, measure, scenario, xyCSV, schedule, dxf, readDXF, scale};
})();
if (typeof module !== 'undefined' && module.exports) module.exports=PlotLedger;
