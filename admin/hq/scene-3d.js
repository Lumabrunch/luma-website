const radians = degrees => degrees * Math.PI / 180;
const subtract = (a,b) => a.map((v,i) => v-b[i]);
const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const normalize = vector => {
  const size = Math.hypot(...vector);
  return vector.map(value => value/size);
};

export function createMeshBuilder() {
  const vertices = [];
  function cuboid(x,z,width,depth,base,height,color,rotation=0,pivot=[x,z]) {
    const c = Math.cos(rotation * Math.PI / 180);
    const s = Math.sin(rotation * Math.PI / 180);
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) => {
      const dx=x+u*width/2-pivot[0], dz=z+v*depth/2-pivot[1];
      return [pivot[0]+c*dx-s*dz,pivot[1]+s*dx+c*dz];
    });
    const points = [base,base+height].flatMap(y => corners.map(([px,pz]) => [px,y,pz]));
    const rgb = color.match(/../g).map(channel => parseInt(channel,16)/255);
    const faces = [
      [[0,1,2,3],.60],[[4,5,6,7],1],[[0,1,5,4],.94],
      [[1,2,6,5],.78],[[2,3,7,6],.86],[[3,0,4,7],.72],
    ];
    for (const [[a,b,c,d],light] of faces) {
      const shaded = rgb.map(value => value*light);
      for (const i of [a,b,c,a,c,d]) vertices.push(...points[i],...shaded);
    }
  }

  return {
    cuboid,
    finish: (anchors,midpoint,radius) => ({vertices:new Float32Array(vertices),anchors,midpoint,radius}),
  };
}

export function createScene3D(canvas) {
  const gl = canvas.getContext('webgl', { alpha:true, antialias:true });
  if (!gl) return null;
  const program = gl.createProgram();
  function attach(type,source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  try {
    attach(gl.VERTEX_SHADER,`
      attribute vec3 position;
      attribute vec3 color;
      uniform vec3 eye;
      uniform vec3 right;
      uniform vec3 up;
      uniform vec3 forward;
      uniform vec2 projection;
      varying vec3 faceColor;
      void main() {
        vec3 delta = position-eye;
        float depth = dot(delta,forward);
        gl_Position = vec4(dot(delta,right)*projection.x,dot(delta,up)*projection.y,
          1.004*depth-0.20,depth);
        faceColor = color;
      }
    `);
    attach(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 faceColor;
      void main() { gl_FragColor = vec4(faceColor,1.0); }
    `);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
  } catch {
    return null;
  }
  const buffer = gl.createBuffer();
  const uniforms = Object.fromEntries(['eye','right','up','forward','projection'].map(name => [name,gl.getUniformLocation(program,name)]));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for (const [name,offset] of [['position',0],['color',12]]) {
    const index = gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,3,gl.FLOAT,false,24,offset);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  let mesh = { vertices:new Float32Array(),anchors:[],midpoint:[0,0,0],radius:5 };

  return {
    setMesh(next) {
      mesh = next;
      gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
    },
    render({ yaw,pitch,zoom,target=mesh.midpoint,radius=mesh.radius }) {
      const azimuth = radians(yaw+24);
      const elevation = radians(pitch);
      const distance = radius*2.85/zoom;
      const eye = target.map((v,i) => v+distance*[
        Math.cos(elevation)*Math.sin(azimuth),Math.sin(elevation),Math.cos(elevation)*Math.cos(azimuth),
      ][i]);
      const forward = normalize(subtract(target,eye));
      const right = normalize(cross(forward,[0,1,0]));
      const up = cross(right,forward);
      const focalLength = 1/Math.tan(radians(36)/2);
      const projection = [focalLength*canvas.height/canvas.width,focalLength];
      for (const [name,value] of Object.entries({eye,right,up,forward})) gl.uniform3fv(uniforms[name],value);
      gl.uniform2fv(uniforms.projection,projection);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES,0,mesh.vertices.length/6);
      return mesh.anchors.map(({world,name,kind}) => {
        const delta = subtract(world,eye);
        const depth = dot(delta,forward);
        return {name,kind,point:[
          (1+dot(delta,right)*projection[0]/depth)*canvas.width/2,
          (1-dot(delta,up)*projection[1]/depth)*canvas.height/2,
        ]};
      });
    },
  };
}
