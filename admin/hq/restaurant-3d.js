import { createMeshBuilder,createScene3D } from './scene-3d.js';

const roomNames = { bar: 'Bar', kitchen: 'Keuken', terrace: 'Terras', office: 'AI Office', door: 'Ingang' };
export function meshFromPlan(shapes) {
  const { cuboid,finish } = createMeshBuilder();
  const anchors = [];
  const toWorld = ([x,y]) => [x/100,y/100];
  const rear = Math.max(0, Math.min(620,...shapes.flatMap(s => s.kind === 'wall' ? [s.from[1],s.to[1]] : [s.from[1]]))-25)/100;
  const midpoint = [5,.25,(rear+6.2)/2];
  const radius = Math.max(5.5,Math.hypot(5.2,(6.4-rear)/2));


  if (shapes.length) {
    cuboid(5,(rear+6.35)/2,10.45,6.35-rear,-.21,.2,'cfb598');
    for (let x=-.16;x<10.15;x+=.32) {
      const shade = Math.round((x+.16)/.32)%2 ? 'f2e7d5' : 'eaddca';
      cuboid(x,(rear+6.35)/2,.317,6.35-rear,-.015,.025,shade);
    }
  }

  for (const shape of shapes) {
    const [x,z] = toWorld(shape.from);
    const rotation = (shape.rotation || 0)%360;
    if (shape.kind === 'table') {
      cuboid(x,z,.58,.43,.36,.065,'c99a6d',rotation);
      for (const dx of [-.22,.22]) for (const dz of [-.15,.15]) {
        cuboid(x+dx,z+dz,.045,.045,0,.37,'735741',rotation,[x,z]);
      }
      for (const dz of [-.35,.35]) {
        cuboid(x,z+dz,.26,.23,.17,.07,'859675',rotation,[x,z]);
        cuboid(x,z+dz*1.25,.25,.055,.20,.20,'738866',rotation,[x,z]);
        cuboid(x,z+dz,.045,.045,0,.18,'78614b',rotation,[x,z]);
      }
      if (shape.label) anchors.push({ name: shape.label, kind: 'table', world:[x,.48,z] });
    } else if (shape.kind === 'wall') {
      const [endX,endZ] = toWorld(shape.to);
      const width = Math.hypot(endX-x,endZ-z);
      if (width > 0) cuboid((x+endX)/2,(z+endZ)/2,width,.10,0,.9,'efe5d6',Math.atan2(endZ-z,endX-x)*180/Math.PI+rotation);
    } else if (['bar','kitchen','terrace'].includes(shape.kind)) {
      const [endX,endZ] = toWorld(shape.to);
      const cx = (x+endX)/2, cz = (z+endZ)/2;
      const w = Math.abs(x-endX), d = Math.abs(z-endZ);
      if (!w || !d) continue;
      const name = shape.label || roomNames[shape.kind];
      function piece(dx,dz,width,depth,base,height,color) {
        cuboid(cx+dx,cz+dz,width,depth,base,height,color,rotation,[cx,cz]);
      }
      piece(0,0,w,d,.012,.022,/wc/i.test(name) ? 'e3e7d9' : 'e5cfb2');
      if (/kast/i.test(name)) {
        piece(0,0,w*.96,d*.9,.035,.43,'ba906a');
        piece(0,0,w,d,.465,.06,'d4ad80');
      } else if (shape.kind === 'bar') {
        piece(0,d*.28,w*.95,d*.29,.034,.64,'a77954');
        piece(0,d*.28,w*.99,d*.33,.674,.085,'d0a277');
        piece(-w*.26,d*.28,w*.14,d*.18,.76,.14,'5e625a');
      } else {
        piece(-w*.46,0,.07,d,.034,.82,'f1e7db');
        if (/wc|afwas|keuken/i.test(name)) {
          piece(0,-d*.24,w*.47,d*.26,.036,.34,'f6f2e9');
          piece(0,-d*.24,w*.33,d*.18,.376,.035,'b5c3ba');
        }
      }
      anchors.push({ name, kind:shape.kind, world:[cx,shape.kind==='bar' ? .92 : .80,cz] });
    } else if (shape.kind === 'office' || shape.kind === 'door') {
      cuboid(x,z,.42,.055,0,.85,shape.kind==='office' ? '697f59' : 'b48c64',rotation);
      cuboid(x+.12,z+.034,.04,.05,.41,.035,'eadab6',rotation,[x,z]);
      anchors.push({ name:roomNames[shape.kind],kind:shape.kind,world:[x,.99,z] });
    } else if (shape.kind === 'text' && shape.label) {
      anchors.push({ name:shape.label, kind:'text', world:[x,.25,z] });
    }
  }
  return finish(anchors,midpoint,radius);
}

export function createRestaurant3D(canvas) {
  const scene = createScene3D(canvas);
  if (!scene) return null;
  return {
    setPlan: shapes => scene.setMesh(meshFromPlan(shapes)),
    render: camera => scene.render(camera),
  };
}
