import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three';

type Point = [number, number, number];
type Fold = [Point, Point, Point, string, string?];

// The paper is two-sided. Each face gets its own pigment and a lighter cut edge.
function paper(folds: Fold[], material: MeshBasicMaterial) {
  const positions: number[] = [], colors: number[] = [];
  for (const [a,b,c,ink,tip] of folds) {
    positions.push(...a,...b,...c);
    for (const tone of [ink,ink,tip ?? ink]) colors.push(...new Color(tone).toArray());
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position',new Float32BufferAttribute(positions,3));
  shape.setAttribute('color',new Float32BufferAttribute(colors,3));
  return new Mesh(shape,material);
}

export function makeCrane() {
  const root = new Group();
  const material = new MeshBasicMaterial({side:DoubleSide,vertexColors:true});
  const nose: Point = [-244,65,0], crown: Point = [-183,116,0], chin: Point = [-167,88,2];
  const keel: Point = [4,-46,0], back: Point = [6,48,0], tail: Point = [239,101,1];
  const wings = [-1,1].map(side => {
    const chest: Point = [-84,0,0], hip: Point = [75,0,0];
    const shoulder: Point = [-38,0,side*32], joint: Point = [49,0,side*32];
    const cheek: Point = [-180,92,side*8];
    const flank: Point = [4,-28,side*30];
    root.add(paper([
      [nose,crown,cheek,'#b12417','#e54b24'], [nose,cheek,chin,'#78191b'],
      [crown,cheek,shoulder,'#fb6034','#c92412'], [cheek,chin,shoulder,'#92211a'],
      [cheek,chest,shoulder,'#b22a18'], [chest,shoulder,keel,'#b6311c','#721c14'],
      [chest,back,shoulder,'#f6633c','#b72519'], [shoulder,back,joint,'#ef4420','#ba2419'],
      [joint,back,hip,'#9f211c'],[joint,hip,tail,'#ee461d','#fa7650'],
      [hip,keel,tail,'#9c221c','#db411c'],[joint,keel,hip,'#811c11'],
      [keel,shoulder,flank,'#a42215'],[joint,shoulder,flank,'#a5281d','#eb3d20'],
      [joint,flank,keel,'#771d16']
    ],material));
    // The two wing hinges run along the top edge of the body.
    const tip: Point = [23,8,side*244], ridge: Point = [14,23,side*70];
    const bend: Point = [96,2,side*80], leading: Point = [-45,1,side*68];
    const near = side>0;
    const wing = paper([
      [[-38,0,0],leading,ridge,'#b9200b','#fa5934'],
      [leading,ridge,tip,near?'#fa562b':'#c53016','#ff8454'],
      [ridge,bend,tip,near?'#d93212':'#aa1c0e','#f55929'],
      [ridge,bend,[49,0,0],'#c52a0e','#861a11'],
      [[-38,0,0],[49,0,0],ridge,'#e53011','#ff6940']
    ],material);
    wing.position.z=side*32;
    root.add(wing);
    return wing;
  });
  function pose(angle: number) {
    wings[0].rotation.x=angle;
    wings[1].rotation.x=-angle;
  }
  return {root,pose,dispose(){
    root.children.forEach(child=>(child as Mesh).geometry.dispose());
    material.dispose();
  }};
}
