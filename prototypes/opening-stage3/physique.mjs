// The body is shared. Only clothing and head surfaces can have a different
// topology. Boots, socks and exposed skin keep the original vertices.
export const isOverlay=name=>/^(head|eye|lip|ear|brow|hair|kit|print|collar|shorts|sleeve)(\.|$)/.test(name);

// Embedded GLB layout: the first set contains the entire neutral athlete,
// followed only by alternate faces and clothes. The rig is never replaced.
export function unpackLooks(rig,looks){
  const neutral=[],layers=new Map();
  for(const p of rig.parts){
    const at=p.name.indexOf('/');
    if(at<0){neutral.push(p);continue;}
    const id=p.name.slice(0,at),name=p.name.slice(at+1);
    if(!isOverlay(name))throw Error('Body replacement is not permitted: '+name);
    if(!layers.has(id))layers.set(id,new Map());
    layers.get(id).set(name,{...p,name});
  }
  const shared=neutral.filter(p=>!isOverlay(p.name));
  const variants=looks.map(({profile,tints})=>{
    if(!profile)return neutral;
    const layer=layers.get(profile.id);
    return neutral.map(p=>{
      if(isOverlay(p.name)){
        const replacement=layer?.get(p.name);
        if(!replacement)throw Error('Missing appearance part: '+p.name);
        return replacement;
      }
      if(!tints[p.name])return p;
      const rgb=Uint8Array.from(atob(tints[p.name]),c=>c.charCodeAt(0));
      if(rgb.length!==p.positions.length)throw Error('Mismatched colour stream');
      return {...p,rgb};
    });
  });
  return {body:{...rig,parts:neutral,triangles:neutral.reduce((n,p)=>n+p.indices.length/3,0)},
    shared,variants};
}
