const defaultNames = { bar: 'Bar', kitchen: 'Keuken', terrace: 'Terras', office: 'AI Office', door: 'Ingang' };

export function paintRestaurant(canvas, shapes, cameraAngle = 0) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if (!shapes.length) return [];

  const minY = Math.max(0, Math.min(...shapes.flatMap(s => ['wall','bar','kitchen','terrace'].includes(s.kind)
    ? [s.from[1],s.to[1]] : [s.from[1]])) - 22);
  const height = 620-minY;
  const radians = cameraAngle*Math.PI/180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const centerY = (minY+620)/2;
  const scale = Math.min(1,930/(.84*Math.hypot(1048,height+23)),420/(.59*Math.hypot(1048,height+23)));
  const project = ([x,y],z=0) => {
    const dx = x-500;
    const dy = y-centerY;
    const rx = dx*cos-dy*sin;
    const ry = dx*sin+dy*cos;
    return [500+scale*(.65*rx-.53*ry),300+scale*(.23*rx+.54*ry)-z];
  };
  function polygon(points, color, z=0) {
    ctx.beginPath();
    for (const [i,point] of points.entries()) {
      const [x,y] = project(point,z);
      if (i===0) ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  const solids = [];
  function slab(points,z,h,colors) {
    solids.push({ points,z,h,colors });
  }
  function drawSlab(points,z,h,colors) {
    const edges = points.map((a,i) => [a,points[(i+1)%points.length]])
      .sort(([a,b],[c,d]) => project(a)[1]+project(b)[1]-project(c)[1]-project(d)[1]);
    for (const [i,[a,b]] of edges.entries()) {
      const face = [project(a,z),project(b,z),project(b,z+h),project(a,z+h)];
      ctx.beginPath();
      ctx.moveTo(...face[0]);
      for (const vertex of face.slice(1)) ctx.lineTo(...vertex);
      ctx.closePath();
      ctx.fillStyle = colors[1+i%2];
      ctx.fill();
    }
    polygon(points,colors[0],z+h);
  }
  const rectangle = (x,y,w,d) => [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
  function rotated(points,[cx,cy],deg=0) {
    const radians = deg*Math.PI/180;
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    return points.map(([x,y]) => [cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]);
  }
  function divider(a,b,h,color,thickness=9) {
    const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    if (!length) return;
    const dx = (b[1]-a[1])/length*thickness;
    const dy = (a[0]-b[0])/length*thickness;
    slab([a,b,[b[0]+dx,b[1]+dy],[a[0]+dx,a[1]+dy]],0,h,color);
  }

  drawSlab(rectangle(-24,minY,1048,height+23),-13,13,['#f2e8d9','#c5a889','#d7bea0']);
  for (let x=0;x<1000;x+=36) {
    polygon(rectangle(x,minY,35,height),x%72 ? '#eee1ce' : '#f1e5d4');
  }
  const zones = shapes.filter(shape => ['bar','kitchen','terrace'].includes(shape.kind));
  const points = [];
  for (const shape of zones) {
    const {from,to,kind,label,rotation} = shape;
    const x = Math.min(from[0],to[0]);
    const y = Math.min(from[1],to[1]);
    const w = Math.abs(from[0]-to[0]);
    const d = Math.abs(from[1]-to[1]);
    const center = [x+w/2,y+d/2];
    const contour = rotated(rectangle(x,y,w,d),center,rotation);
    const name = label || defaultNames[kind];
    const wc = /wc/i.test(name);
    const cabinet = /kast/i.test(name);
    const floor = kind === 'bar' ? '#e5cbaa' : wc ? '#e9e9df' : '#e8d9c5';
    polygon(contour,floor,1);
    if (cabinet) {
      slab(contour,1,25,['#cfaa7f','#af8d6a','#bd9a74']);
    } else if (kind === 'bar') {
      const counter = rectangle(x+9,y+d-53,Math.max(1,w-18),43);
      slab(rotated(counter,center,rotation),1,32,['#c19266','#8e6243','#aa7a56']);
    } else {
      divider(contour[0],contour[3],29,['#f0e7dc','#d0bfa9','#deccb8']);
      if (w>45 && d>50) {
        const fixture = rectangle(x+w*.28,y+d*.17,w*.38,d*.22);
        slab(rotated(fixture,center,rotation),1,15,['#fbf8f0','#c7c2b7','#d6d2c8']);
      }
    }
    points.push({ name, point: project(center,cabinet ? 30 : kind==='bar' ? 32 : 23), kind });
  }

  for (const shape of shapes.filter(shape => shape.kind === 'wall')) {
    const center = [(shape.from[0]+shape.to[0])/2,(shape.from[1]+shape.to[1])/2];
    const [a,b] = rotated([shape.from,shape.to],center,shape.rotation);
    divider(a,b,44,['#f6eee1','#d8c6ae','#e6d6c1'],10);
  }
  for (const table of shapes.filter(shape => shape.kind === 'table').sort((a,b) => project(a.from)[1]-project(b.from)[1])) {
    const [x,y] = table.from;
    const turn = points => rotated(points,[x,y],table.rotation);
    for (const dy of [-36,26]) {
      slab(turn(rectangle(x-12,y+dy,24,14)),0,10,['#9da88a','#75846a','#8e9b7c']);
    }
    slab(turn(rectangle(x-28,y-20,56,40)),5,16,['#d5af84','#b7895f','#c59b72']);

  }
  for (const shape of shapes.filter(shape => shape.kind === 'door' || shape.kind === 'office')) {
    const [x,y] = shape.from;
    const [a,b] = rotated([[x-22,y],[x+22,y]],shape.from,shape.rotation);
    divider(a,b,38,shape.kind==='office' ? ['#6b805c','#465b3c','#586e4c'] : ['#d3a27d','#9e714f','#b38765']);
    points.push({ name: defaultNames[shape.kind], point: project(shape.from,45), kind: shape.kind });
  }
  const depth = solid => solid.points.reduce((sum,point) => sum+project(point)[1],0)/solid.points.length;
  solids.sort((a,b) => depth(a)-depth(b));
  for (const {points,z,h,colors} of solids) drawSlab(points,z,h,colors);
  for (const item of shapes.filter(shape => shape.label && ['table','text'].includes(shape.kind))) {
    const [x,y] = project(item.from,item.kind === 'table' ? 23 : 8);
    ctx.fillStyle = '#394a32';
    ctx.font = '12px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(item.label,x,y,item.kind === 'table' ? 42 : 180);
  }
  return points;
}
