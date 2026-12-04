export function enclosingPracticeFrame(elements,note){
 if(!note||note.isDeleted)return null;
 return elements.find(e=>!e.isDeleted&&e.type==='frame'&&e.width>0&&e.height>0&&e.x<=note.x&&e.y<=note.y&&e.x+e.width>=note.x+note.width&&e.y+e.height>=note.y+note.height)||null;
}
