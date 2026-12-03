import { createMeshBuilder,createScene3D } from './scene-3d.js';
import { meshFromPlan } from './restaurant-3d.js';
import { officeMesh } from './office-3d.js';

const titles = { restaurant:'Restaurant',office:'AI Office' };
const officeEntrance = [10.96,0,6.19];

function makeBuilding(shapes) {
  const restaurant = meshFromPlan(shapes);
  const office = officeMesh();
  const door = shapes.findLast(shape => shape.kind === 'office');
  const [x,z] = door ? door.from.map(v => v/100) : [10,5];
  const edges = [
    { distance:Math.abs(10-x),out:[1,0] },{ distance:Math.abs(x),out:[-1,0] },
    { distance:Math.abs(6.2-z),out:[0,1] },
    { distance:Math.abs(restaurant.midpoint[2]*2-6.2-z),out:[0,-1] },
  ];
  const [dx,dz] = edges.sort((a,b) => a.distance-b.distance)[0].out;
  const angle = Math.atan2(-dz,-dx);
  const gap = door ? .64 : 1.4;
  function placeOffice([px,py,pz]) {
    const u = px-officeEntrance[0];
    const v = pz-officeEntrance[2];
    return [
      x+dx*gap+u*Math.cos(angle)-v*Math.sin(angle),
      py,
      z+dz*gap+u*Math.sin(angle)+v*Math.cos(angle),
    ];
  }
  for (let i=0;i<office.vertices.length;i+=6) {
    office.vertices.set(placeOffice(office.vertices.subarray(i,i+3)),i);
  }
  const connector = createMeshBuilder();
  if (door) {
    const middle = [x+dx*gap/2,z+dz*gap/2];
    const turn = Math.atan2(dz,dx)*180/Math.PI;
    connector.cuboid(...middle,gap+.22,.78,-.19,.20,'b59876',turn);
    connector.cuboid(...middle,gap+.22,.60,.011,.027,'e6d3b7',turn);
  }
  const connectorMesh = connector.finish([], [0,0,0], 0);
  const vertices = new Float32Array(restaurant.vertices.length+office.vertices.length+connectorMesh.vertices.length);
  vertices.set(restaurant.vertices);
  vertices.set(office.vertices,restaurant.vertices.length);
  vertices.set(connectorMesh.vertices,restaurant.vertices.length+office.vertices.length);
  const centers = { restaurant:restaurant.midpoint,office:placeOffice(office.midpoint) };
  const rect = (left,top,right,bottom) => [[left,0,top],[right,0,top],[right,0,bottom],[left,0,bottom]];
  const footprints = {
    restaurant:rect(-.22,restaurant.midpoint[2]*2-6.45,10.22,6.4),
    office:rect(-.15,-.15,11.15,7.25).map(placeOffice),
  };
  const corners = Object.values(footprints).flat();
  const xs = corners.map(point => point[0]);
  const zs = corners.map(point => point[2]);
  const midpoint = [(Math.min(...xs)+Math.max(...xs))/2,.28,(Math.min(...zs)+Math.max(...zs))/2];
  const radius = Math.max(...corners.map(([px,,pz]) => Math.hypot(px-midpoint[0],pz-midpoint[2])));
  const anchors = Object.entries(footprints).flatMap(([kind,points]) => [
    { kind,name:titles[kind],world:[centers[kind][0],1.53,centers[kind][2]] },
    ...points.map(world => ({kind,name:'corner',world})),
    ...points.map(([x,,z]) => ({kind,name:'roof',world:[x,1.53,z]})),
  ]);
  return { mesh:{vertices,anchors,midpoint,radius},centers,radii:{restaurant:restaurant.radius,office:office.radius},connected:Boolean(door) };
}

function contains(polygon,[x,y]) {
  let inside = false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [ax,ay] = polygon[i], [bx,by] = polygon[j];
    if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside = !inside;
  }
  return inside;
}

export function createBuildingView(root) {
  const canvas = root.querySelector('canvas');
  const renderer = createScene3D(canvas);
  const status = root.querySelector('#building-status');
  const open = root.querySelector('#open-focused-room');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = Array.from(root.querySelectorAll('button[data-focus]'));
  const overlay = root.querySelector('#building-pins');
  let building;
  let focus = 'overview';
  let camera;
  let frame = 0;
  let footprints = {};
  let drag;
  let suppressClick = false;
  const initialAngle = {yaw:-36,pitch:52};
  const pins = Object.fromEntries(Object.entries(titles).map(([key,title]) => {
    const pin = document.createElement('span');
    pin.textContent = title;
    overlay.append(pin);
    return [key,pin];
  }));
  function view(key) {
    const {yaw,pitch} = camera || initialAngle;
    return key==='overview'
      ? {target:building.mesh.midpoint,radius:building.mesh.radius,yaw,pitch,zoom:1.40}
      : {target:building.centers[key],radius:building.radii[key],yaw,pitch,zoom:1.12};
  }
  function draw() {
    let anchors = renderer.render(camera);
    if (focus==='overview' && camera.target.every((value,index) => value===building.mesh.midpoint[index])) {
      const corners = anchors.filter(anchor => anchor.name==='corner' || anchor.name==='roof');
      const overflow = Math.max(1,...corners.flatMap(({point:[x,y]}) => [
        Math.abs(x-canvas.width/2)/(canvas.width/2-24),
        Math.abs(y-canvas.height/2)/(canvas.height/2-20),
      ]));
      if (overflow>1) anchors = renderer.render({...camera,zoom:camera.zoom/(overflow*1.025)});
    }
    footprints = {restaurant:[],office:[]};
    for (const {kind,name,point:[x,y]} of anchors) {
      if (name==='corner') footprints[kind].push([x,y]);
      else if (name!=='roof') {
        const pin = pins[kind];
        pin.style.left = x/canvas.width*100+'%';
        pin.style.top = y/canvas.height*100+'%';
        pin.hidden = (focus!=='overview' && focus!==kind) || x<25 || x>canvas.width-25 || y<12 || y>canvas.height-12;
      }
    }
  }
  function select(key, animate=true) {
    if (!building || !renderer) return;
    focus = key;
    for (const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.focus===key));
    open.hidden = key==='overview';
    if (!open.hidden) {
      open.href = key==='office' ? '#kantoor' : '#restaurant';
      open.textContent = 'Open '+titles[key]+' →';
    }
    status.textContent = key==='overview'
      ? building.connected ? 'Sleep om te draaien. Klik op het restaurant of kantoor om in te zoomen.' : 'Plaats een kantoordeur in de schets om de ruimtes te verbinden.'
      : 'Ingezoomd op '+titles[key]+'.';
    const target = view(key);
    cancelAnimationFrame(frame);
    if (!animate || reduced.matches || !camera) {
      camera = target;
      draw();
      return;
    }
    const start = camera;
    const began = performance.now();
    function step(now) {
      const t = Math.min(1,(now-began)/550);
      const ease = t*t*(3-2*t);
      const mix = (a,b) => a+(b-a)*ease;
      camera = {
        target:target.target.map((value,i) => mix(start.target[i],value)),
        radius:mix(start.radius,target.radius),yaw:mix(start.yaw,target.yaw),
        pitch:mix(start.pitch,target.pitch),zoom:mix(start.zoom,target.zoom),
      };
      draw();
      if (t<1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
  }
  for (const button of buttons) button.addEventListener('click',() => select(button.dataset.focus));
  function roomAt(event) {
    const rect = canvas.getBoundingClientRect();
    const point = [(event.clientX-rect.left)*canvas.width/rect.width,(event.clientY-rect.top)*canvas.height/rect.height];
    return Object.keys(footprints).find(kind => contains(footprints[kind],point));
  }
  function rotate(yaw,pitch) {
    camera = {...camera,yaw,pitch:Math.max(14,Math.min(85,pitch))};
    draw();
  }
  canvas.addEventListener('pointerdown',event => {
    if (!camera || drag || event.button!==0) return;
    suppressClick = false;
    drag = { id:event.pointerId,x:event.clientX,y:event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event => {
    if (drag?.id!==event.pointerId) {
      canvas.classList.toggle('over-room',Boolean(roomAt(event)));
      return;
    }
    const dx = event.clientX-drag.x;
    const dy = event.clientY-drag.y;
    if (!drag.start && Math.hypot(dx,dy)<6) return;
    if (!drag.start) {
      cancelAnimationFrame(frame);
      drag.start = camera;
      canvas.classList.add('rotating');
      suppressClick = true;
    }
    rotate(drag.start.yaw-dx*.45,drag.start.pitch+dy*.30);
  });
  function stopDrag(event) {
    if (drag?.id!==event.pointerId) return;
    drag = undefined;
    canvas.classList.remove('rotating');
  }
  canvas.addEventListener('pointerup',stopDrag);
  canvas.addEventListener('pointercancel',stopDrag);
  canvas.addEventListener('lostpointercapture',stopDrag);
  canvas.addEventListener('keydown',event => {
    const deltas = {ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,8],ArrowDown:[0,-8]};
    if (!camera || !Object.hasOwn(deltas,event.key)) return;
    event.preventDefault();
    cancelAnimationFrame(frame);
    const [dyaw,dpitch] = deltas[event.key];
    rotate(camera.yaw+dyaw,camera.pitch+dpitch);
  });
  canvas.addEventListener('pointerleave',() => canvas.classList.remove('over-room'));
  canvas.addEventListener('click',event => {
    if (suppressClick) return;
    const room = roomAt(event);
    if (room) select(room);
  });
  return {
    load(shapes) {
      if (!renderer || !shapes.length) {
        canvas.hidden = true;
        overlay.hidden = true;
        for (const button of buttons) button.disabled = true;
        open.hidden = true;
        status.textContent = renderer ? 'Teken een restaurantplattegrond om het gebouw te bekijken.' : 'Deze browser ondersteunt de gezamenlijke 3D-weergave niet. Open Restaurant of AI Office afzonderlijk.';
        return;
      }
      canvas.hidden = false;
      overlay.hidden = false;
      for (const button of buttons) button.disabled = false;
      building = makeBuilding(shapes);
      renderer.setMesh(building.mesh);
      select('overview',false);
    },
  };
}
