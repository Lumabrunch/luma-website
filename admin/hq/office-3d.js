import { createMeshBuilder,createScene3D } from './scene-3d.js';
import { stations } from './office.js';

export function officeMesh(statusById=new Map(),time=0) {
  const {cuboid,finish} = createMeshBuilder();
  const anchors = [];
  const wood = 'c29b76';
  const baseGreen = '566e51';

  function table(x,z,width,depth,top=.75) {
    for (const dx of [-width*.39,width*.39]) for (const dz of [-depth*.35,depth*.35]) {
      cuboid(x+dx,z+dz,.08,.08,0,top,'745d49');
    }
    cuboid(x,z,width,depth,top,.09,wood);
  }
  function chair(x,z,direction=1) {
    cuboid(x,z,.46,.44,.32,.11,'879479');
    cuboid(x,z+direction*.20,.44,.07,.40,.42,'748368');
    cuboid(x,z,.08,.08,0,.32,'605c4b');
  }
  function plant(x,z) {
    cuboid(x,z,.38,.38,0,.31,'a87558');
    cuboid(x,z,.08,.08,.31,.40,baseGreen);
    for (const [dx,dz,h,shade] of [[-.17,0,.48,'70895e'],[.17,.09,.43,'526b50'],[0,-.12,.60,'80996a']]) {
      cuboid(x+dx,z+dz,.25,.23,h,.19,shade);
    }
  }
  function person(x,z,jacket,index,active) {
    const skin = ['c99e78','a66e54','d4a686'][index];
    const hair = ['584437','352a25','725540'][index];
    cuboid(x,z,.38,.23,.49,.43,jacket);
    cuboid(x,z,.25,.24,.92,.28,skin);
    cuboid(x,z+.021,.27,.25,1.14,.11,hair);
    for (const side of [-1,1]) {
      const offset = active ? Math.sin(time/130+side*2)*.07 : 0;
      cuboid(x+side*.22,z-.12+offset,.12,.29,.69,.13,jacket);
      cuboid(x+side*.22,z-.26+offset,.10,.10,.71,.09,skin);
      cuboid(x+side*.11,z-.15,.13,.31,.39,.13,'575d54');
      cuboid(x+side*.11,z-.31,.14,.18,.10,.15,'575d54');
    }
  }

  cuboid(5.5,3.55,11.3,7.4,-.23,.22,'d0b596');
  for (let x=.14;x<11;x+=.31) {
    cuboid(x,3.55,.305,7.10,-.01,.023, Math.round(x/.31)%2 ? 'efe5d7' : 'e5d7c3');
  }
  cuboid(5.5,.04,11,.10,0,1.48,'f1e8db');
  cuboid(.05,3.55,.10,7.1,0,1.42,'e8dece');
  for (const x of [1.73,3.23,4.73,6.23,7.73]) {
    cuboid(x,.105,1.19,.04,.65,.59,'aebfb3');
    cuboid(x,.131,.035,.04,.65,.59,'f3eee1');
  }
  cuboid(9.53,.125,1.51,.06,.65,.62,'6f8261');
  cuboid(9.53,.161,1.32,.04,.74,.43,'e4d3b9');
  cuboid(6.7,3.19,7.65,.12,0,.58,'ded0bc');
  cuboid(6.7,3.19,7.7,.16,.58,.06,'bf9d79');
  cuboid(1.43,4.49,2.38,2.53,.014,.026,'aeb698');
  table(1.43,4.43,1.46,1.04,.73);
  for (const [x,z,direction] of [[1.05,3.57,-1],[1.80,3.57,-1],[1.05,5.25,1],[1.80,5.25,1]]) chair(x,z,direction);
  cuboid(1.53,6.27,1.96,.56,0,.83,'a7805e');
  cuboid(1.53,6.27,2.05,.64,.83,.09,'d6b18c');
  cuboid(1.92,6.25,.25,.17,.92,.15,'52695b');
  cuboid(10.96,6.19,.07,.80,0,1.28,'6f8260');
  for (const [x,z] of [[.42,.51],[10.61,.71],[.45,5.85],[8.49,6.50]]) plant(x,z);

  const places = [[2.34,1.55],[5.01,1.55],[7.68,1.55],[4.32,4.77],[6.58,4.77],[9.33,4.77]];
  for (const [i,station] of stations.entries()) {
    const [x,z] = places[i];
    const state = statusById.get(station.id);
    table(x,z,1.59,.67);
    chair(x,z+.56);
    cuboid(x,z-.15,.63,.08,.91,.39,'485547');
    cuboid(x,z-.103,.55,.028,.97,.26,'97b8a2');
    cuboid(x,z-.12,.31,.22,.84,.05,'645d4c');
    cuboid(x,z+.19,.42,.18,.84,.033,'f1e9db');
    cuboid(x+.60,z+.15,.11,.11,.84,.12,'fbf3e3');
    const signal = {running:'419952',waiting:'d49c43',error:'c2624d',crashed:'c2624d',success:'849574'}[state?.status] || 'aca995';
    cuboid(x-.61,z+.15,.10,.10,.84,.13,signal);
    if (station.kind === 'agent') {
      person(x,z+.45,station.jacket.replace('#',''),i,state?.liveRunning);
    }
    anchors.push({ name:station.label,kind:station.kind,world:[x,1.60,z] });
  }
  anchors.push({ name:'Naar restaurant',kind:'return',world:[10.82,1.42,6.19] });
  return finish(anchors,[5.5,.26,3.56],6.05);
}

export function createOfficeView(canvas, overlay) {
  const renderer = createScene3D(canvas);
  if (!renderer) return null;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let statuses = new Map();
  let yaw = -1;
  let pitch = 46;
  let frame = 0;
  let drag;
  function paint(time=0,rebuild=false) {
    if (rebuild) renderer.setMesh(officeMesh(statuses,time));
    const anchors = renderer.render({yaw,pitch,zoom:1.04});
    for (const [index,{point:[x,y]}] of anchors.entries()) {
      const control = overlay.children[index];
      if (!control) continue;
      control.style.left = x/canvas.width*100+'%';
      control.style.top = y/canvas.height*100+'%';
    }
  }
  function animate() {
    cancelAnimationFrame(frame);
    const running = [...statuses.values()].some(state => state.liveRunning);
    if (!running || reducedMotion.matches || document.hidden || !canvas.getClientRects().length) {
      paint(0,true);
      return;
    }
    function tick(time) {
      paint(time,true);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  canvas.addEventListener('pointerdown',event => {
    if (event.button !== 0 || drag) return;
    drag = { id:event.pointerId,x:event.clientX,y:event.clientY,yaw,pitch };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event => {
    if (drag?.id !== event.pointerId) return;
    yaw = drag.yaw-(event.clientX-drag.x)*.40;
    pitch = Math.max(15,Math.min(83,drag.pitch+(event.clientY-drag.y)*.28));
    paint();
  });
  function drop(event) {
    if (drag?.id === event.pointerId) drag = undefined;
  }
  canvas.addEventListener('pointerup',drop);
  canvas.addEventListener('pointercancel',drop);
  canvas.addEventListener('keydown',event => {
    const deltas = {ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,8],ArrowDown:[0,-8]};
    if (!Object.hasOwn(deltas,event.key)) return;
    event.preventDefault();
    const [dyaw,dpitch] = deltas[event.key];
    yaw += dyaw;
    pitch = Math.max(15,Math.min(83,pitch+dpitch));
    paint();
  });
  window.addEventListener('hashchange',() => requestAnimationFrame(animate));
  document.addEventListener('visibilitychange',animate);
  reducedMotion.addEventListener('change',animate);
  return {
    update(next) {
      statuses = next;
      animate();
    }
  };
}
