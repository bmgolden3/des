// SPDX-License-Identifier: Apache-2.0
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {readRows, measure, scenario, xyCSV, schedule, dxf, readDXF} = require('../geometry');
const sample = name => fs.readFileSync(path.join(__dirname, '..', 'examples', name), 'utf8');
const first = measure(readRows(sample('courtyard.csv')));
const next = measure(readRows(sample('revision.csv')));
const square = [[0,0],[10,0],[10,10],[0,10]];
const close = (x,y) => assert.ok(Math.abs(x-y) <= 1e-8, x+' != '+y);

test('moving a notch can change area without changing perimeter', () => {
  assert.equal(first.area,714);
  assert.equal(next.area,774);
  assert.equal(next.area-first.area,60);
  close(first.perimeter,108+Math.sqrt(72));
  close(first.perimeter,next.perimeter);
});
test('a repeated closing point does not add a zero edge', () => {
  assert.deepEqual(measure([...square,square[0]]),measure(square));
});
test('concave area is unchanged by rotation, translation and reversal', () => {
  const moved = first.points.map(([x,y])=>[90000000-y,80000000+x]).reverse();
  const out = measure(moved);
  assert.equal(out.winding,'Clockwise');
  assert.equal(out.area,first.area);
  close(out.perimeter,first.perimeter);
});
test('azimuth starts at grid north and increases clockwise', () => {
  const out = measure(square);
  assert.deepEqual(out.edges.map(e=>e.azimuth),[90,0,270,180]);
  assert.equal(out.edges.at(-1).to,1);
  close(first.edges[1].azimuth,45);
});
test('equivalent drawings in five units give equal results', () => {
  for (const [unit,side] of Object.entries({m:0.3048,cm:30.48,mm:304.8,in:12,ft:1})) {
    const out = measure(square.map(p=>p.map(x=>x*side)),unit);
    close(out.area,9.290304);
    close(out.perimeter,12.192);
  }
  assert.throws(()=>measure(square,''));
  assert.throws(()=>measure(square,'toString'));
});
test('FSI on gross and net area use different bases', () => {
  assert.deepEqual(scenario(next,10,2.5,'net'),{removed:77.4,net:696.6,floor:1741.5});
  assert.equal(scenario(next,'10','2.5','gross').floor,1935);
  assert.equal(scenario(next,100,2.5,'net').floor,0);
  assert.equal(scenario(next,0,0,'gross').floor,0);
});
test('reject missing, invalid and out-of-range assumptions', () => {
  for(const value of ['',' ',NaN,-0.01,101,'--1','2,5',Infinity]){
    assert.throws(()=>scenario(first,value,1,'gross'));
    assert.throws(()=>scenario(first,0,value,'net'));
  }
  assert.throws(()=>scenario(first,0,1,'other'));
});
test('coordinate text accepts a BOM, optional header and decimal exponents', () => {
  assert.deepEqual(readRows('\uFEFFEasting,Northing\r\n0;0\n10 0\n1e1\t10\n0,+10.0'),square);
  for(const s of ['3,','0,1,2','1e999 2','=2+2,0','X,Y\nX,Y','1f 2','0'.repeat(100001)])
    assert.throws(()=>readRows(s));
});
test('reject duplicate points, a bow tie, edge contact and backtracking', () => {
  for(const points of [
    [[0,0],[2,0],[2,2],[2,0]],
    [[0,0],[2,2],[2,0],[0,2]],
    [[0,0],[4,0],[4,4],[2,0],[0,4]],
    [[0,0],[2,0],[1,0],[2,2],[0,2]],
    [[0,0],[1,0],[2,0]],
    [[0,0],[0,0.0000001],[2,2]],
    [[0,0],[1,0],[0,NaN]],
    [[0,0],[1e9,0],[0,4]], [[0,0],[1,1]]
  ]) assert.throws(()=>measure(points));
  assert.equal(measure([[0,0],[1,0],[2,0],[2,2],[0,2]]).area,4);
});
test('500 points and an optional closing point fit the limit', () => {
  const circle = Array.from({length:500},(_,i)=>[Math.cos(i*Math.PI/250),Math.sin(i*Math.PI/250)]);
  assert.equal(measure([...circle,circle[0]]).edges.length,500);
  assert.throws(()=>measure([...circle,[1,1]]));
});
test('CSV exports use metres and preserve edge order', () => {
  const feet = measure(square,'ft');
  assert.deepEqual(measure(readRows(xyCSV(feet))),feet);
  assert.equal(schedule(feet).split('\n')[4],'4,1,0,3.048,3.048,180');
});
test('sample DXF files match their CSV files and round-trip', () => {
  for(const name of ['courtyard','revision']){
    const plot = measure(readRows(sample(name+'.csv')));
    for(const raw of [sample(name+'.dxf'),dxf(plot),dxf(plot).replaceAll('\r','')]){
      const data = readDXF(raw);
      assert.equal(data.unit,'m');
      assert.deepEqual(measure(data.rings[0].points,data.unit),plot);
    }
  }
});
const raw = dxf(first).replaceAll('\r','');
const change = (tag,value) => raw.replace('70\n1\n10\n','70\n1\n'+tag+'\n'+value+'\n10\n');
test('DXF insertion units determine the input selector', () => {
  for(const [code,unit] of [[0,''],[1,'in'],[2,'ft'],[4,'mm'],[5,'cm'],[6,'m'],[21,'']]){
    assert.equal(readDXF(raw.replace('70\n6\n','70\n'+code+'\n')).unit,unit);
  }
  assert.equal(readDXF(raw.replace('9\n$INSUNITS\n70\n6\n','')).unit,'');
});
test('unsupported geometry must not be silently approximated', () => {
  for(const input of [
    change(42,0.5),change(40,0.1),change(43,1),change(67,1),change(410,'Layout1'),
    change(230,-1),raw.replace('70\n1\n10','70\n0\n10'),raw.replace('90\n7','90\n8'),
    raw.replace('EOF',''),raw.replace('LWPOLYLINE','SPLINE'),raw+'\0','invalid'
  ]) assert.throws(()=>readDXF(input));
});
test('multiple outlines are separate and skipped curves are reported', () => {
  const entity = s => s.slice(s.indexOf('0\nLWPOLYLINE'),s.lastIndexOf('0\nENDSEC'));
  const all = raw.replace(entity(raw),entity(raw)+entity(change(42,1))+entity(raw).replace('8\n0\n','8\nSite B\n'));
  const data = readDXF(all);
  assert.deepEqual(data.rings.map(r=>r.layer),['0','Site B']);
  assert.match(data.rejected[0],/curved edge/);
});
