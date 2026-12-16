// Only the private opening study uses these fittings. The printed number
// and the rating in the supplied still have no catalogue or draw identity.
export const featured=Object.freeze({
  id:'yamal', name:'Lamine Yamal', number:10, height:1.78, position:'RWF', rating:88
});

// Author poses and face landmarks in Studio XI's rest space. Use the same
// conversion on the field and on export, including the ball and root travel.
export const actorScale=profile=>profile?profile.height/1.839:1;
