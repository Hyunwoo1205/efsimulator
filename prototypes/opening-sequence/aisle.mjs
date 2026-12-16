// Pitch reflections and rim lighting use the same metre positions and clock.
// The two emitters at each depth light up together ahead of the next stride.
export const aisleX=1.40;
export const aisleJets=[
  // z, ignition, extinction
  [-4.55,3.04,4.60],[-3.35,3.51,5.16],[-2.15,4.00,5.80],
  [-.95,4.54,6.60],[.25,5.09,6.89],[1.45,5.63,6.89]
];

// Each depth is packed as a contiguous pair. Never shorten the buffer or
// reorder additive layers. The shader suppresses the unlit suffix during
// the entrance, then reuses all rows at the wide shot. Compare at the
// precision of the shader's float attributes, retaining ties.
export function aisleCount(s,perPair){
  if(s>10)return aisleJets.length*perPair;
  const t=Math.fround(s);
  for(let i=aisleJets.length-1;i>=0;i--){
    if(t>=Math.fround(aisleJets[i][1]))return (i+1)*perPair;
  }
  return 0;
}
