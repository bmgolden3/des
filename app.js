// SPDX-License-Identifier: Apache-2.0
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const core = PlotLedger;
  const format = (n, digits=2) => n.toLocaleString('en-US',{
    minimumFractionDigits:digits,maximumFractionDigits:digits
  });
  const signed = n => (n>0?'+':'') + format(n);
  const sqft = m2 => m2 / (0.3048**2);
  const demo = '0,0\n30,0\n36,6\n36,24\n22,24\n22,18\n0,18';
  const revision = demo.replace('22,24\n22,18\n0,18','18,24\n18,20\n0,20');
  let current, reference, dxfData, importToken=0, labels=true, pending=false;
  const report = (id, message) => {
    $(id).textContent = message;
    $(id).hidden = !message;
  };
  function draw(plot) {
    const svg = $('drawing');
    svg.replaceChildren();
    const el = (tag, attrs, text) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      if (text!==undefined) node.textContent = text;
      svg.append(node);
    };
    const ref=reference?.plot;
    const all=plot.points.concat(ref?.points || []);
    const xs=all.map(p=>p[0]), ys=all.map(p=>p[1]);
    const x0=Math.min(...xs),y0=Math.min(...ys);
    const w=Math.max(...xs)-x0,h=Math.max(...ys)-y0;
    const scale=Math.min(482/w,270/h);
    const map = ([x,y]) => [320+(x-x0-w/2)*scale, 188-(y-y0-h/2)*scale];
    for(let x=0;x<=640;x+=32) el('line',{x1:x,x2:x,y1:0,y2:395,stroke:'#e4eae1'});
    for(let y=0;y<=395;y+=32) el('line',{x1:0,x2:640,y1:y,y2:y,stroke:'#e4eae1'});
    const ink='#103c37', paper='#f6f8f3';
    const textStyle={fill:ink,'text-anchor':'middle','font-size':18,'font-weight':600,
      stroke:paper,'stroke-width':5,'paint-order':'stroke','stroke-linejoin':'round'};
    const points=plot.points.map(map);
    el('polygon',{points:points.join(' '),fill:'#b6e0ce','fill-opacity':0.68,
      stroke:'#116957','stroke-width':3,'stroke-linejoin':'round'});
    if(ref) el('polygon',{points:ref.points.map(map).join(' '),fill:'none',
      stroke:'#ae4e27','stroke-width':2.3,'stroke-dasharray':'9 6'});
    const n=points.length;
    const placed=[];
    function label(x,y,text,size,colour) {
      const dx=text.length*size*.31+3,dy=size*.6;
      x=Math.max(dx+4,Math.min(636-dx,x));
      y=Math.max(15,Math.min(349,y));
      if (placed.some(([a,b,i,j])=>Math.abs(x-a)<dx+i && Math.abs(y-b)<dy+j)) return;
      placed.push([x,y,dx,dy]);
      el('text',{...textStyle,x,y:y+size*.33,'font-size':size,fill:colour},text);
    }
    for (let i=0;i<n;i++) {
      const [x,y]=points[i];
      el('circle',{cx:x,cy:y,r:n>60?2:4,stroke:paper,'stroke-width':1.5,fill:ink});
      if(n<=32) label(x+12,y-14,String(i+1),17,ink);
    }
    if(labels && n<=32) plot.edges.forEach((edge,i)=>{
      const [x,y]=points[i], [u,v]=points[(i+1)%n];
      const norm=Math.hypot(u-x,v-y);
      if(norm < 50) return;
      const offset=plot.winding==='Clockwise' ? -22 : 22;
      label((x+u)/2-offset*(v-y)/norm,(y+v)/2+offset*(u-x)/norm,format(edge.length),18,'#135c53');
    });
    el('text',{...textStyle,x:603,y:35},'N');
    el('path',{d:'M603 43 L613 78 L603 70 L593 78 Z',fill:ink});
    const max=125/scale;
    const base=10**Math.floor(Math.log10(max));
    const step=[5,2,1].find(k=>k*base<=max)*base;
    const end=27+step*scale;
    el('path',{d:'M27 366v10M27 371H'+end+'M'+end+' 366v10',stroke:ink,'stroke-width':2});
    el('text',{...textStyle,x:end+10,y:377,'text-anchor':'start','font-size':16},Number(step.toPrecision(6))+' m');
    el('text',{...textStyle,x:614,y:377,'text-anchor':'end','font-size':15},'Grid north · metres');
  }
  function updateFactors() {
    report('factorError','');
    for (const id of ['removed','net','floor','floorft']) $(id).textContent='—';
    $('print').disabled=!current;
    if (!current) return;
    try {
      const a=core.scenario(current,$('deduct').value,$('fsi').value,$('basis').value);
      for (const [id,value] of Object.entries({...a,floorft:sqft(a.floor)})) $(id).textContent=format(value);
    } catch(e) {
      $('print').disabled=true;
      report('factorError',e.message);
    }
  }
  function render() {
    current=null;
    report('error','');
    report('diff','');
    $('rows').replaceChildren();
    $('drawing').replaceChildren();
    $('chartTitle').textContent=$('title').value.trim() || 'Untitled boundary';
    for(const id of ['area','ft','yard','length']) $(id).textContent='—';
    $('orientation').textContent='';
    $('count').textContent='Boundary';
    try {
      if(pending) throw new Error('Select an outline or finish the import first.');
      const p=core.measure(core.readRows($('xy').value),$('unit').value);
      draw(p);
      $('count').textContent=p.points.length+' corners · '+($('unit').selectedOptions[0].textContent)+' input';
      $('orientation').textContent=p.winding;
      $('area').textContent=format(p.area);
      $('ft').textContent=format(sqft(p.area));
      $('yard').textContent=format(sqft(p.area)/9);
      $('length').textContent=format(p.perimeter);
      const fragment=document.createDocumentFragment();
      p.edges.forEach((e,i)=>{
        const row=document.createElement('tr');
        for(const value of [e.from+' → '+e.to,...p.points[i].map(v=>format(v,3)),format(e.length,3),
          format(Number(e.azimuth.toFixed(2))%360)+'°']){
          const cell=document.createElement('td'); cell.textContent=value; row.append(cell);
        }
        fragment.append(row);
      });
      $('rows').append(fragment);
      if(reference) {
        const ref=reference.plot, delta=p.area-ref.area;
        report('diff','Compared with '+reference.name+' ('+format(ref.area)+' m²) · Area '+signed(delta)+
          ' m² ('+signed(delta/ref.area*100)+'%) · Perimeter '+signed(p.perimeter-ref.perimeter)+' m. '+
          'Use the same origin and grid for both drawings.');
      }
      current=p;
    } catch(e) {report('error',e.message);}
    $('diagram').hidden=!current;
    $('empty').hidden=!!current;
    $('refLegend').hidden=!reference || !current;
    $('clear').hidden=!reference;
    for(const b of document.querySelectorAll('.action')) b.disabled=!current;
    updateFactors();
  }
  function resetSource() {
    importToken++;
    dxfData=null; pending=false;
    $('ringWrap').hidden=true;
    $('ring').replaceChildren();
    report('importError','');
    $('fileMessage').textContent='Text DXF up to 5 MB. Use a closed, straight LWPOLYLINE.';
  }
  function loadExample(compare) {
    resetSource();
    $('title').value=compare ? 'Courtyard · revised sample' : 'Courtyard · sample';
    $('xy').value=compare ? revision : demo;
    $('unit').value='m';
    reference=compare ? {name:'Courtyard · sample',plot:core.measure(core.readRows(demo))}:null;
    $('deduct').value='0'; $('fsi').value='1'; $('basis').value='net';
    render();
  }
  function chooseRing() {
    const ring=dxfData?.rings[Number($('ring').value)];
    if(!ring || !$('ring').value) {pending=true;render();return;}
    pending=false;
    $('xy').value=ring.points.map(p=>p.join(',')).join('\n');
    $('title').value=(dxfData.name+' · '+ring.layer).slice(0,70);
    render();
  }
  $('ring').onchange=chooseRing;
  $('file').onchange=async event=>{
    const file=event.target.files[0];
    if(!file) return;
    event.target.value='';
    const token=++importToken;
    pending=true;render();
    try {
      if(file.size>5000000) throw new Error('Use a file smaller than 5 MB.');
      const content=await file.text();
      if(token!==importToken) return;
      const name=file.name.replace(/\.[^.]*$/,'').slice(0,65);
      if(/\.dxf$/i.test(file.name)) {
        const data=core.readDXF(content);
        resetSource();
        dxfData={...data,name};
        $('unit').value=data.unit;
        const picker=$('ring');
        picker.append(new Option('Select a boundary…',''));
        data.rings.forEach((r,i)=>picker.append(new Option((i+1)+' · '+r.layer+' · '+r.points.length+' points',String(i))));
        $('ringWrap').hidden=data.rings.length===1;
        $('fileMessage').textContent=data.rings.length+' outline(s). '+(data.unit?'Check drawing unit '+data.unit+'.':'Choose the DXF units.')+
          (data.rejected.length?' Skipped '+data.rejected.length+' polyline(s), including '+data.rejected[0]+'.':'');
        $('xy').value='';
        $('title').value=name;
        picker.value=data.rings.length===1?'0':'';
        chooseRing();
      } else {
        const rows=core.readRows(content);
        if(rows.length<3) throw new Error('At least three corners are required.');
        resetSource();
        $('xy').value=rows.map(p=>p.join(',')).join('\n');
        $('title').value=name;
        $('unit').value='';
        $('fileMessage').textContent='CSV loaded. Verify your coordinate unit.';
        render();
      }
    } catch(e) {
      if(token!==importToken) return;
      pending=!!(dxfData && !$('ring').value);
      report('importError','Import failed. '+e.message+' Previous input retained.');
      render();
    }
  };
  $('xy').oninput=()=>{resetSource();render();};
  $('unit').onchange=render;
  $('title').oninput=render;
  for(const id of ['deduct','fsi','basis']) $(id).oninput=updateFactors;
  $('pin').onclick=()=>{if(current) reference={name:$('chartTitle').textContent,plot:current};render();};
  $('clear').onclick=()=>{reference=null;render();};
  $('labels').onclick=()=>{
    labels=!labels;
    $('labels').setAttribute('aria-pressed',String(labels));
    $('labels').textContent=labels?'Lengths on':'Lengths off';
    if(current) draw(current);
  };
  function demoButton(compare) {
    if (($('xy').value!==demo && $('xy').value!==revision || reference && reference.name!=='Courtyard · sample') &&
        !window.confirm('Replace this boundary, reference and assumptions with sample data?')) return;
    loadExample(compare);
  }
  $('example').onclick=()=>demoButton(false);
  $('updateExample').onclick=()=>demoButton(true);
  $('print').onclick=()=>{if(current && !$('print').disabled)window.print();};
  function save(name,content,type) {
    const url=URL.createObjectURL(new Blob([content],{type}));
    const link=document.createElement('a');
    link.href=url;link.download=name;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('cad').onclick=()=>{if(current)save('boundary-m.dxf',core.dxf(current),'application/dxf');};
  $('edges').onclick=()=>{if(current)save('edges-m.csv',core.schedule(current),'text/csv');};
  $('vertices').onclick=()=>{if(current)save('coordinates-m.csv',core.xyCSV(current),'text/csv');};
  loadExample(false);
})();
