// Schwarzschild null geodesics in the plane through eye, centre and image pixel.
// Units are Schwarzschild radii. The eye is fixed, zoom changes the field of view.
// u = 1/r obeys u'' + u = (3/2) u². A ray can meet the tilted disc once every π.
// Store inverse radii for the first three intersections and the exit angle.
// A square-root parameterisation spends the most texels near the critical curve.
export function traceTable(width=1537, steps=320) {
  const height = steps+1, data = new Float32Array(width*height*4);
  const d=1/28, bCritical=Math.sqrt(27)/2;
  const edge=Math.asin(bCritical*d*Math.sqrt(1-d)), h=Math.PI/steps;
  for (let i=0;i<width;i++) {
    const q=(i/(width-1)-.375);
    const radius=q<0 ? 1-q*q/(.375**2) : 1+13*q*q/(.625**2);
    let u=d,v=d*Math.sqrt(1-d)/(Math.max(.00001,radius)*Math.tan(edge));
    let exit=0;
    let off = i*4;
    const acc = value => value*(1.5*value-1);
    for(let j=0; j<=3*steps; j++) {
      if(j<=steps) data[off+4*width*j]=u;
      if(j>=steps && j<=steps*2) data[off+4*width*(j-steps)+1]=u;
      if(j>=steps*2) data[off+4*width*(j-steps*2)+2]=u;
      if(u>=1 || u<0)continue;
      const a=acc(u), b=acc(u+h*v*.5);
      const c=acc(u+h*(v+h*a*.5)*.5), e=acc(u+h*(v+b*h*.5));
      const next=u+h*(v+h*(a+b+c)/6);
      v+=h/6*(a+2*b+2*c+e);
      if(next<=0) {
        exit=h*(j+u/(u-next)); u=-.04;
      } else u=Math.min(1.1,next);
    }
    if(!exit && radius>1) exit=3*Math.PI;
    for(let j=0;j<=steps;j++) data[off+4*width*j+3]=exit;
  }
  return {data,width,height}
}
