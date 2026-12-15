import { BufferGeometry, Vector3 } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Keep the silvered panes as a fallback. A vanity has one coplanar mesh,
// even where two mirrors hang side by side.
export function addMirrors(model, mobile) {
  model.updateMatrixWorld();
  for (const node of model.children.filter((obj) => obj.userData.mirrorRoom)) {
    const glass = node.getObjectByProperty('isMesh', true);
    const { position } = glass.geometry.attributes;
    // Unpack only the arch outlines. Reflector takes its plane from its
    // origin and local +Z, whereas the packed mesh has a shared scene origin.
    const points = Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(glass.matrixWorld),
    );
    const shape = new BufferGeometry().setFromPoints(points).setIndex(glass.geometry.index);
    shape.computeBoundingBox();
    const center = shape.boundingBox.getCenter(new Vector3());
    shape.center();
    const mirror = new Reflector(shape, {
      color: 0xb0babb,
      textureWidth: mobile ? 384 : 768,
      textureHeight: mobile ? 512 : 640,
      multisample: 0,
    });
    mirror.position.copy(center);
    mirror.position.z += 0.001;
    mirror.userData.mirrorRoom = node.userData.mirrorRoom;
    model.add(mirror);
  }
}
