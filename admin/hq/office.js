export const stations = [
  { id: 'lD2g6tDa5lQvf2pi', label: 'Sorteerder', kind: 'agent', x: 110, y: 118, jacket: '#6f8470' },
  { id: 'LL5Vys9OBz3aazTP', label: 'Trendonderzoeker', kind: 'agent', x: 304, y: 118, jacket: '#ae7358' },
  { id: 'hLD16jiGHjL4srCQ', label: 'Contentmaker', kind: 'agent', x: 498, y: 118, jacket: '#77758a' },
  { id: 'gNRJOY9L3PsqqDl3', label: 'Facturen', kind: 'automation', x: 302, y: 300 },
  { id: 'Hjc00FWsewBrUQP1', label: 'Factuurcontrole', kind: 'check', x: 502, y: 300 },
  { id: '909bRncVrS5MnFCH', label: 'Maandafsluiting', kind: 'automation', x: 514, y: 423 },
];

export function project(x, y, z = 0) {
  return [365 + .86 * x - .64 * y, 100 + .31 * x + .48 * y - z];
}

export function paintOffice(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  function polygon(vertices, fill) {
    ctx.beginPath();
    for (const [i, vertex] of vertices.entries()) {
      const [x, y] = project(...vertex);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function box(x, y, z, w, d, h, top, front, side) {
    polygon([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]], side);
    polygon([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]], front);
    polygon([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]], top);
  }
  function mark(x, y, z, value, color, size) {
    const [px, py] = project(x, y, z);
    ctx.font = size + 'px system-ui';
    ctx.fillStyle = color;
    ctx.fillText(value, px, py);
  }
  function plant(x, y) {
    box(x, y, 0, 19, 19, 19, '#a87557', '#b8866d', '#88583d');
    for (const [dx, dy, z, angle] of [[2,5,21,-.8],[11,4,36,.4],[18,10,26,1]]) {
      const [px, py] = project(x+dx, y+dy, z);
      ctx.beginPath();
      ctx.ellipse(px, py, 7, 14, angle, 0, 2 * Math.PI);
      ctx.fillStyle = z > 30 ? '#73845d' : '#526b4c';
      ctx.fill();
    }
  }
  function furniture(x, y, w, d, h, colors) {
    for (const [dx,dy] of [[4,4],[w-11,4],[4,d-11],[w-11,d-11]]) {
      box(x+dx,y+dy,0,7,7,h,'#c39b73','#927054','#735640');
    }
    box(x,y,h,w,d,7,...colors);
  }
  function desk(station) {
    const {x,y,jacket} = station;
    const wood = ['#d6b38d','#b88e68','#9c7556'];
    furniture(x-53,y-54,108,49,37,wood);
    box(x-17,y-47,44,32,12,4,'#535c52','#3b483e','#293a31');
    box(x-26,y-52,48,50,5,26,'#637466','#36574c','#354139');
    box(x-22,y-45,44,42,11,2,'#efe8d7','#9d8b73','#7f6a56');
    box(x+35,y-30,44,8,8,9,'#fffae9','#e7dac1','#bba784');
    box(x-14,y+3,0,26,20,19,'#9b9f82','#747e69','#5b6955');
    if (jacket) {
      box(x-13,y+1,19,25,19,23,jacket,jacket,'#4c554d');
      box(x-8,y+5,42,15,12,15,'#6e5043','#d9af8a','#ad805f');
    }
  }
  box(0,0,-12,675,440,12,'#e8dbc4','#be9c7d','#a9866c');
  for (let x=0;x<675;x+=25) {
    polygon([[x,0,0],[x+24,0,0],[x+24,440,0],[x,440,0]], x%50 ? '#eee1ca' : '#e5d6be');
  }
  box(0,0,0,675,11,84,'#eeeadc','#f5eee0','#c8b7a0');
  box(0,10,0,11,422,84,'#eee8d7','#bca78d','#e4dac7');
  for (const x of [70,215,360]) {
    box(x,12,31,96,3,43,'#a4b4a1','#b7c8bb','#a0aa98');
    box(x+46,16,31,4,2,43,'#f2eee2','#f2eee2','#f2eee2');
  }
  mark(515,19,49,'LUMA', '#536249', 29);
  box(12,191,0,650,8,19,'#c5ad8b','#b89c7c','#99805e');
  polygon([[17,220,1],[224,220,1],[224,405,1],[17,405,1]], '#b6bca2');
  furniture(45,268,146,69,34,['#d5af87','#b58c69','#9b7354']);
  for (const [x,y] of [[65,243],[123,243],[63,344],[128,344]]) {
    box(x,y,0,31,22,20,'#9ca68c','#78866e','#637057');
  }
  mark(25,231,3,'Vergaderruimte', '#394a32', 15);
  mark(230,174,3,'Contentstudio', '#394a32', 19);
  mark(262,354,3,'Financiële administratie', '#394a32', 17);
  plant(30,57);
  plant(629,83);
  for (const station of stations) desk(station);
  box(89,409,0,104,24,30,'#d4ab83','#ad835f','#946c51');
  mark(28,424,2,'Receptie', '#394a32', 15);
  plant(223,403);
}
