import * as THREE from 'three';

export function gridMaterial({ pitch, radius, top }) {
  const material = new THREE.MeshStandardMaterial({
    name: 'TapGrid',
    color: 0x8c96a0,
    metalness: 0.68,
    roughness: 0.38,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tapGrid = { value: new THREE.Vector3(pitch, radius, top) };
    const shared = `
      varying vec3 tapPosition;
      varying vec3 tapView;
    `;
    shader.vertexShader =
      shared +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      tapPosition = position;
      vec3 eye = isOrthographic ? vec3(0., 0., 1.) : -mvPosition.xyz;
      tapView = inverseTransformDirection(eye, modelViewMatrix);
    `,
      );
    shader.fragmentShader =
      shared +
      'uniform vec3 tapGrid;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 cell = mod(tapPosition.xz, tapGrid.x) - tapGrid.x * 0.5;
      float r = tapGrid.y;
      float distanceToRim = length(cell) - r;
      float pixel = max(0.01, length(fwidth(tapPosition.xz)) * 0.45);
      if (abs(tapPosition.y - tapGrid.z) < 0.001) {
        // Intersect the view ray with the cylinder to shade its wall at the apparent depth.
        vec3 ray = normalize(tapView);
        float slope = max(length(ray.xz), 0.0001);
        vec2 axis = ray.xz / slope;
        float along = dot(cell, axis);
        float depth = (along + sqrt(max(0., r*r - dot(cell,cell) + along*along))) * abs(ray.y) / slope;
        float lip = 1. - smoothstep(0., 0.28 + pixel, abs(distanceToRim));
        float aperture = 1. - smoothstep(-pixel, pixel, distanceToRim);
        float occlusion = exp(-max(depth, 0.) * 0.72);
        vec3 wall = vec3(0.006, 0.009, 0.013) + outgoingLight * occlusion * 0.46;
        outgoingLight = mix(outgoingLight, wall, aperture) + vec3(0.16) * lip * min(1., 0.36 / pixel);
      }
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}
