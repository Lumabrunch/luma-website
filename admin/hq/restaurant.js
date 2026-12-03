import { readHQ, usesAdminSession, readPlan, savePlan } from './hq-access.js';
import { createBuildingView } from './building-3d.js';
import { createRestaurant3D } from './restaurant-3d.js';
import { paintRestaurant } from './restaurant-model.js';

const el = id => document.getElementById(id);
const canvas = el('restaurant-canvas');
const ctx = canvas.getContext('2d');
const grid = 20;
const storageKey = 'luma-hq-restaurant-plan-v1';
const zones = {
  bar: ['Bar', '#efd9bc'],
  kitchen: ['Keuken', '#eee2cf'],
  terrace: ['Terras', '#e7e9da'],
};
const labels = { table: 'Tafel', door: 'Deur', office: 'Naar AI Office', text: 'Tekst' };
const isZone = kind => Object.hasOwn(zones, kind);
const isLine = kind => kind === 'wall' || isZone(kind);
const tools = document.querySelectorAll('[data-tool]');
const known = new Set(['wall', ...Object.keys(zones), ...Object.keys(labels)]);
let tool = 'wall';
let shapes = [];
let selected = -1;
const history = [];
let localPlan = false;
let previewAvailable = false;
let drag = null;
let cursor = null;
let keyboardStart = null;

function validPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    point[0] >= 0 && point[0] <= canvas.width && point[1] >= 0 && point[1] <= canvas.height;
}
function decode(raw) {
  const data = JSON.parse(raw);
  if (data.version !== 1 || !Array.isArray(data.shapes) || data.shapes.length > 2000 ||
      !data.shapes.every(shape => shape && known.has(shape.kind) && validPoint(shape.from) &&
        (shape.rotation === undefined || Number.isFinite(shape.rotation)) &&
        (!isLine(shape.kind) || validPoint(shape.to)) && typeof shape.label === 'string' && shape.label.length <= 32)) {
    throw new Error('Ongeldige schets');
  }
  return data.shapes;
}
function encode() {
  return JSON.stringify({ version: 1, unit: 'schetsraster', shapes }, null, 2);
}
let saveTimer = 0;
function save() {
  localPlan = true;
  if (usesAdminSession) {
    // Opslaan in de database (tabel hq_plano), kort na de laatste wijziging.
    el('drawing-status').textContent = 'Opslaan…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await savePlan(JSON.parse(encode()));
        el('drawing-status').textContent = 'Opgeslagen';
      } catch {
        el('drawing-status').textContent = 'Niet opgeslagen – geen verbinding. Download je schets als reserve.';
      }
    }, 600);
    render();
    return;
  }
  try {
    localStorage.setItem(storageKey, encode());
    el('drawing-status').textContent = shapes.length ? 'Opgeslagen in deze browser' : 'Lege schets';
  } catch {
    el('drawing-status').textContent = 'Browseropslag niet beschikbaar. Download je schets om die te bewaren.';
  }
  render();
}
try {
  const raw = usesAdminSession ? null : localStorage.getItem(storageKey);
  if (raw) {
    shapes = decode(raw);
    localPlan = true;
    if (shapes.length) el('drawing-status').textContent = 'Schets uit deze browser geopend';
  }
} catch {
  el('drawing-status').textContent = 'De opgeslagen schets kon niet worden geopend.';
}

function center({ kind, from, to }) {
  return isLine(kind) ? [(from[0]+to[0])/2,(from[1]+to[1])/2] : from;
}
function rotatePoint([x,y], [cx,cy], angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [cx+(x-cx)*cos-(y-cy)*sin,cy+(x-cx)*sin+(y-cy)*cos];
}
function angle(shape) {
  return (shape.rotation || 0) * Math.PI / 180;
}
function bounds({ kind, from: [x,y], to, label }) {
  if (isLine(kind)) {
    const padding = kind === 'wall' ? 12 : 4;
    return [Math.min(x,to[0])-padding,Math.min(y,to[1])-padding,
      Math.abs(x-to[0])+2*padding,Math.abs(y-to[1])+2*padding];
  }
  if (kind === 'table') return [x-39,y-30,78,60];
  const width = Math.min(220,Math.max(46,(label || labels[kind]).length*13));
  return kind === 'text' ? [x-width/2,y-15,width,30] : [x-width/2,y-12,width,46];
}
function hit(shape, point) {
  const [x,y] = rotatePoint(point,center(shape),-angle(shape));
  if (shape.kind === 'wall') {
    const [ax,ay] = shape.from;
    const dx = shape.to[0]-ax;
    const dy = shape.to[1]-ay;
    const lengthSq = dx*dx+dy*dy;
    const ratio = lengthSq ? Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/lengthSq)) : 0;
    return Math.hypot(x-ax-ratio*dx,y-ay-ratio*dy) <= 13;
  }
  const [left,top,width,height] = bounds(shape);
  return x>=left && x<=left+width && y>=top && y<=top+height;
}
function transformed(shape, selectedShape = false) {
  const [x,y] = center(shape);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle(shape));
  ctx.translate(-x,-y);
  drawShape(shape);
  if (selectedShape) {
    ctx.strokeStyle = '#815437';
    ctx.lineWidth = 2;
    ctx.setLineDash([6,4]);
    ctx.strokeRect(...bounds(shape));
  }
  ctx.restore();
}
function drawShape({ kind, from: [x,y], to, label }) {
  ctx.fillStyle = '#394a32';
  ctx.strokeStyle = '#394a32';
  ctx.lineWidth = 3;
  ctx.font = '23px Figtree, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (kind === 'wall') {
    ctx.beginPath();
    ctx.lineWidth = 5;
    ctx.moveTo(x,y);
    ctx.lineTo(...to);
    ctx.stroke();
    return;
  }
  if (isZone(kind)) {
    const [name, color] = zones[kind];
    const left = Math.min(x,to[0]);
    const top = Math.min(y,to[1]);
    const width = Math.abs(x-to[0]);
    const height = Math.abs(y-to[1]);
    ctx.fillStyle = color;
    ctx.fillRect(left,top,width,height);
    ctx.strokeStyle = '#998466';
    ctx.strokeRect(left,top,width,height);
    ctx.fillStyle = '#394a32';
    if (width > 45 && height > 26) ctx.fillText(label || name,left+width/2,top+height/2,width-10);
    return;
  }
  if (kind === 'table') {
    ctx.beginPath();
    ctx.roundRect(x-35,y-26,70,52,10);
    ctx.fillStyle = '#e4d3b9';
    ctx.fill();
    ctx.strokeStyle = '#a48258';
    ctx.stroke();
    ctx.fillStyle = '#394a32';
    ctx.fillText(label || labels[kind],x,y,60);
    return;
  }
  if (kind === 'door' || kind === 'office') {
    ctx.beginPath();
    ctx.lineWidth = kind === 'office' ? 8 : 5;
    ctx.strokeStyle = '#815437';
    ctx.moveTo(x-16,y);
    ctx.lineTo(x+16,y);
    ctx.stroke();
    ctx.fillText(labels[kind],x,y+20);
    return;
  }
  ctx.fillText(label,x,y,220);
}
function render() {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle = '#eee8db';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x=grid;x<canvas.width;x+=grid) { ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); }
  for (let y=grid;y<canvas.height;y+=grid) { ctx.moveTo(0,y); ctx.lineTo(canvas.width,y); }
  ctx.stroke();
  // Draw areas first so walls and furniture remain visible across editing order.
  const display = shapes.map((shape,index) => ({ shape, index })).sort((a,b) => Number(isZone(b.shape.kind))-Number(isZone(a.shape.kind)));
  for (const {shape,index} of display) {
    const actual = drag?.moving === index ? moved(shape,drag.from,drag.to) : shape;
    transformed(actual,index === selected);
  }
  if (drag && isLine(tool)) {
    ctx.globalAlpha = .6;
    drawShape({ kind: tool, from: drag.from, to: drag.to, label: '' });
    ctx.globalAlpha = 1;
  }
  if (cursor && document.activeElement === canvas) {
    ctx.strokeStyle = '#815437';
    ctx.lineWidth = 2;
    ctx.strokeRect(cursor[0]-7,cursor[1]-7,14,14);
  }
  el('office-door-link').hidden = !shapes.some(shape => shape.kind === 'office');
  const selectedZone = shapes[selected];
  const canRename = tool === 'select' && selectedZone && isZone(selectedZone.kind);
  el('drawing-rename').hidden = !canRename;
  if (canRename && document.activeElement !== el('drawing-room-name')) {
    el('drawing-room-name').value = selectedZone.label || zones[selectedZone.kind][0];
  }
  el('drawing-left').disabled = selected < 0;
  el('drawing-right').disabled = selected < 0;
  el('drawing-undo').disabled = !history.length && !shapes.length;
  el('drawing-export').disabled = !shapes.length;
  canvas.setAttribute('aria-label', 'Schets van het restaurant · ' + shapes.length + ' elementen');
}
function rawPoint(event, rect = canvas.getBoundingClientRect()) {
  return [(event.clientX-rect.left)*canvas.width/rect.width,(event.clientY-rect.top)*canvas.height/rect.height];
}
function point(event, rect) {
  const [x,y] = rawPoint(event, rect);
  const snap = (value, max) => Math.max(0,Math.min(max,Math.round(value/grid)*grid));
  return [snap(x,canvas.width),snap(y,canvas.height)];
}
function moved(shape, from, to) {
  const endpoints = isLine(shape.kind) ? [shape.from,shape.to] : [shape.from];
  const offset = (axis,max) => Math.max(-Math.min(...endpoints.map(p => p[axis])),
    Math.min(max-Math.max(...endpoints.map(p => p[axis])), to[axis]-from[axis]));
  const dx = offset(0,canvas.width);
  const dy = offset(1,canvas.height);
  const translate = ([x,y]) => [x+dx,y+dy];
  return { ...shape, from: translate(shape.from), ...(isLine(shape.kind) ? { to: translate(shape.to) } : {}) };
}
function record(index, next) {
  history.push({ index, previous: shapes[index] });
  shapes[index] = next;
  selected = index;
  save();
}
function pick(at) {
  const indices = shapes.map((_,index) => index).reverse();
  return indices.find(index => !isZone(shapes[index].kind) && hit(shapes[index],at)) ??
    indices.find(index => hit(shapes[index],at)) ?? -1;
}
function commit(from,to) {
  if (shapes.length >= 2000) {
    el('drawing-status').textContent = 'De schets heeft het maximum van 2.000 elementen bereikt.';
    return;
  }
  if (isLine(tool) && (from[0] === to[0] && from[1] === to[1])) return;
  if (isZone(tool) && (from[0] === to[0] || from[1] === to[1])) return;
  const label = el('drawing-label').value.trim();
  if (tool === 'text' && !label) {
    el('drawing-status').textContent = 'Vul eerst de tekst in en tik daarna op de schets.';
    return;
  }
  record(shapes.length, { kind: tool, from, to, label: ['text','table'].includes(tool) ? label : '' });
}
for (const button of tools) {
  button.addEventListener('click', () => {
    tool = button.dataset.tool;
    keyboardStart = null;
    for (const control of tools) control.setAttribute('aria-pressed', String(control === button));
    el('drawing-label-wrap').hidden = !['table','text'].includes(tool);
    el('drawing-tip').textContent = tool === 'select'
      ? 'Tik op een onderdeel of versleep het. Gebruik Linksom of Rechtsom om het te draaien.'
      : isLine(tool) ? 'Sleep van beginpunt naar eindpunt.' : 'Tik op de plek waar je dit wilt plaatsen.';
    canvas.classList.toggle('selecting', tool === 'select');
    render();
  });
}
canvas.addEventListener('pointerdown', event => {
  if (drag || event.button !== 0) return;
  cursor = null;
  keyboardStart = null;
  const rect = canvas.getBoundingClientRect();
  const from = point(event, rect);
  if (tool === 'select') {
    selected = pick(rawPoint(event, rect));
    render();
    if (selected < 0) return;
  }
  drag = { from, to: from, rect, pointer: event.pointerId, moving: tool === 'select' ? selected : undefined };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (drag?.pointer !== event.pointerId) return;
  drag.to = point(event, drag.rect);
  render();
});
canvas.addEventListener('pointerup', event => {
  if (drag?.pointer !== event.pointerId) return;
  const { from,moving,rect } = drag;
  drag = null;
  const to = point(event, rect);
  if (moving === undefined) commit(from,to);
  else if (from[0] !== to[0] || from[1] !== to[1]) record(moving,moved(shapes[moving],from,to));
  render();
});
canvas.addEventListener('pointercancel', event => {
  if (drag?.pointer !== event.pointerId) return;
  drag = null;
  render();
});
canvas.addEventListener('focus', render);
canvas.addEventListener('blur', render);
canvas.addEventListener('keydown', event => {
  const arrows = { ArrowLeft: [-grid,0], ArrowRight: [grid,0], ArrowUp: [0,-grid], ArrowDown: [0,grid] };
  if (!Object.hasOwn(arrows,event.key) && !['Enter',' '].includes(event.key)) return;
  event.preventDefault();
  cursor ||= [canvas.width/2,canvas.height/2];
  if (Object.hasOwn(arrows,event.key)) {
    const [dx,dy] = arrows[event.key];
    if (tool === 'select' && selected >= 0) record(selected,moved(shapes[selected],[0,0],[dx,dy]));
    cursor = [Math.max(0,Math.min(canvas.width,cursor[0]+dx)),Math.max(0,Math.min(canvas.height,cursor[1]+dy))];
  } else if (tool === 'select') {
    selected = pick(cursor);
  } else if (isLine(tool) && !keyboardStart) {
    keyboardStart = cursor;
  } else {
    commit(keyboardStart || cursor,cursor);
    keyboardStart = null;
  }
  render();
});
el('drawing-rename').addEventListener('submit', event => {
  event.preventDefault();
  const shape = shapes[selected];
  const label = el('drawing-room-name').value.trim();
  if (shape && isZone(shape.kind) && label && label !== shape.label) record(selected,{ ...shape, label });
});
function rotate(degrees) {
  const shape = shapes[selected];
  if (!shape) return;
  record(selected,{ ...shape, rotation: ((shape.rotation || 0)+degrees+360)%360 });
}
el('drawing-left').addEventListener('click', () => rotate(-15));
el('drawing-right').addEventListener('click', () => rotate(15));
el('drawing-undo').addEventListener('click', () => {
  const operation = history.pop();
  if (operation?.previous) {
    shapes[operation.index] = operation.previous;
    selected = operation.index;
  } else {
    shapes.pop();
    selected = -1;
  }
  save();
});
el('drawing-export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([encode()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'luma-restaurant-schets.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
});
el('drawing-import').addEventListener('click', () => el('drawing-file').click());
el('drawing-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 1_000_000) throw new Error('Te groot');
    const imported = decode(await file.text());
    if (shapes.length && !confirm('Vervang de huidige schets door het geopende bestand?')) return;
    shapes = imported;
    history.length = 0;
    selected = -1;
    save();
  } catch {
    el('drawing-status').textContent = 'Dit bestand kon niet als Luma-schets worden geopend.';
  }
});
const buildingView = createBuildingView(el('gebouw'));
function showView() {
  const overview = !location.hash || location.hash === '#gebouw';
  const restaurant = location.hash === '#restaurant';
  const control = location.hash === '#controle';
  el('gebouw').hidden = !overview;
  el('restaurant').hidden = !restaurant;
  el('controle').hidden = !control;
  el('office-view').hidden = overview || restaurant || control;
  const active = overview ? '#gebouw' : location.hash;
  for (const link of document.querySelectorAll('a[href="#gebouw"],a[href="#restaurant"],a[href="#kantoor"],a[href="#controle"],a[href="#overzicht"],a[href="#register"]')) {
    if (link.hash === active) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
  if (overview) buildingView.load(shapes);
}
const model = el('restaurant-model');
const modelCanvas = el('restaurant-model-canvas');
const canvas3D = el('restaurant-3d-canvas');
const controls3D = ['restaurant-tilt-up','restaurant-tilt-down','restaurant-zoom-in','restaurant-zoom-out'];
const defaultCamera = { yaw:0,pitch:44,zoom:1.04 };
let renderer3D = createRestaurant3D(canvas3D);
let camera = { ...defaultCamera };
let cameraTarget = camera;
let animation = 0;
let orbit = null;

function updateRendererVisibility() {
  canvas3D.hidden = !renderer3D;
  modelCanvas.hidden = Boolean(renderer3D);
  for (const id of controls3D) el(id).hidden = !renderer3D;
}
updateRendererVisibility();
canvas3D.addEventListener('webglcontextlost',event => {
  event.preventDefault();
  renderer3D = null;
  updateRendererVisibility();
  renderModel();
});
function renderScene() {
  return renderer3D ? renderer3D.render(camera) : paintRestaurant(modelCanvas,shapes,camera.yaw);
}
function positionControls() {
  const points = renderScene();
  const controls = el('restaurant-points').children;
  for (const [index,{point:[x,y]}] of points.entries()) {
    if (!controls[index]) continue;
    controls[index].style.left = x/10+'%';
    controls[index].style.top = y/modelCanvas.height*100+'%';
  }
}
function announceCamera() {
  el('restaurant-angle').textContent = ((Math.round(camera.yaw)%360+360)%360)+'°';
}
function moveCamera(change) {
  cancelAnimationFrame(animation);
  const target = { ...cameraTarget,...change };
  target.pitch = Math.max(12,Math.min(85,target.pitch));
  target.zoom = Math.max(.68,Math.min(1.7,target.zoom));
  cameraTarget = target;
  const start = camera;
  const began = performance.now();
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 360;
  function step(now) {
    const progress = duration ? Math.min((now-began)/duration,1) : 1;
    const eased = 1-Math.pow(1-progress,3);
    camera = Object.fromEntries(Object.keys(target).map(key => [key,start[key]+(target[key]-start[key])*eased]));
    positionControls();
    if (progress < 1) animation = requestAnimationFrame(step);
    else announceCamera();
  }
  animation = requestAnimationFrame(step);
}
el('restaurant-turn-left').addEventListener('click',() => moveCamera({yaw:cameraTarget.yaw-45}));
el('restaurant-turn-right').addEventListener('click',() => moveCamera({yaw:cameraTarget.yaw+45}));
el('restaurant-reset-view').addEventListener('click',() => moveCamera({ ...defaultCamera,yaw:Math.round(camera.yaw/360)*360 }));
el('restaurant-tilt-up').addEventListener('click',() => moveCamera({pitch:cameraTarget.pitch+10}));
el('restaurant-tilt-down').addEventListener('click',() => moveCamera({pitch:cameraTarget.pitch-10}));
el('restaurant-zoom-in').addEventListener('click',() => moveCamera({zoom:cameraTarget.zoom*1.2}));
el('restaurant-zoom-out').addEventListener('click',() => moveCamera({zoom:cameraTarget.zoom/1.2}));
canvas3D.addEventListener('pointerdown',event => {
  if (orbit || event.button !== 0) return;
  cancelAnimationFrame(animation);
  cameraTarget = camera;
  orbit = { pointer:event.pointerId,x:event.clientX,y:event.clientY,start:camera };
  canvas3D.setPointerCapture(event.pointerId);
});
canvas3D.addEventListener('pointermove',event => {
  if (orbit?.pointer !== event.pointerId) return;
  camera = {
    ...orbit.start,
    yaw:orbit.start.yaw-(event.clientX-orbit.x)*.45,
    pitch:Math.max(12,Math.min(85,orbit.start.pitch+(event.clientY-orbit.y)*.32)),
  };
  cameraTarget = camera;
  positionControls();
});
function endOrbit(event) {
  if (orbit?.pointer !== event.pointerId) return;
  orbit = null;
  announceCamera();
}
canvas3D.addEventListener('pointerup',endOrbit);
canvas3D.addEventListener('pointercancel',endOrbit);
canvas3D.addEventListener('keydown',event => {
  const action = {
    ArrowLeft:'restaurant-turn-left',ArrowRight:'restaurant-turn-right',ArrowUp:'restaurant-tilt-up',
    ArrowDown:'restaurant-tilt-down','+':'restaurant-zoom-in','-':'restaurant-zoom-out',Home:'restaurant-reset-view',
  }[event.key];
  if (!action) return;
  event.preventDefault();
  el(action).click();
});
function setPreview(show) {
  model.hidden = !show;
  el('restaurant-editor').hidden = show;
  el('restaurant-preview').setAttribute('aria-pressed',String(show));
  el('restaurant-edit').setAttribute('aria-pressed',String(!show));
  if (show) renderModel();
}
function renderModel() {
  const count = shapes.filter(shape => shape.kind === 'table').length;
  renderer3D?.setPlan(shapes);
  const points = renderScene();
  const detail = el('restaurant-detail');
  function showDetail(title,text) {
    const heading = document.createElement('h2');
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    detail.replaceChildren(heading,body);
  }
  showDetail(shapes.length ? 'Ruimte bekijken' : 'Plattegrond openen',
    shapes.length ? 'Kies een ruimte op de plattegrond.' : 'Open of teken een plattegrond via Schets bewerken.');
  el('restaurant-meta').textContent = shapes.length
    ? (renderer3D ? '3D · ' : 'Isometrische weergave · ') + (localPlan ? 'Jouw schets' : 'Voorlopige plattegrond') + ' · ' + count + ' getekende tafels'
    : previewAvailable ? 'Op deze schets staan nog geen onderdelen.' : 'De voorlopige plattegrond kon niet worden geladen.';
  el('restaurant-points').replaceChildren(...points.map(({name,point:[x,y],kind}) => {
    const office = kind === 'office';
    const control = document.createElement(office ? 'a' : 'button');
    control.className = 'workstation';
    control.style.left = x/10+'%';
    control.style.top = y/modelCanvas.height*100+'%';
    control.textContent = office ? name+' →' : name;
    if (office) {
      control.href = '#kantoor';
    } else {
      control.type = 'button';
      control.setAttribute('aria-controls','restaurant-detail');
      control.addEventListener('click',() => {
        showDetail(name,kind === 'door' ? 'Ingang op de restaurantschets.' : 'Ruimte op de voorlopige restaurantplattegrond.');
      });
    }
    return control;
  }));
}
el('restaurant-preview').addEventListener('click',() => setPreview(true));
el('restaurant-edit').addEventListener('click',() => setPreview(false));
if (!localPlan) {
  try {
    let remote;
    if (usesAdminSession) {
      const plan = await readPlan();
      if (!plan) throw new Error('Plattegrond niet beschikbaar');
      remote = decode(JSON.stringify(plan));
    } else {
      const response = await readHQ('layout');
      if (!response.ok) throw new Error('Plattegrond niet beschikbaar');
      remote = decode(await response.text());
    }
    if (!localPlan) shapes = remote;
    previewAvailable = true;
  } catch {
    el('drawing-status').textContent = 'Teken een schets of open een opgeslagen bestand.';
  }
}
setPreview(true);

window.addEventListener('hashchange', showView);
showView();
render();
