import { AdditiveBlending, Box3, ShaderMaterial } from 'three';

// The logs, grate and reflected light are static. Only the little meshes
// rising from the logs move. UV.x measures height along each flame and
// UV.y gives it a distinct phase, shared by every point on a ring.
export function lightHearth(model) {
  const fire = model.getObjectByName('Fire')?.getObjectByProperty('isMesh', true);
  if (!fire) return;
  const time = { value: 0 };
  const bounds = new Box3().setFromObject(fire).expandByScalar(0.13);
  fire.material = new ShaderMaterial({
    uniforms: { time },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float height;
      void main() {
        height = uv.x;
        vec4 p = modelMatrix * vec4(position, 1.0);
        float rise = time * 6.2 - height * 4.0;
        float drift = sin(rise + uv.y * 9.0);
        float curl = sin(rise * 1.77 + uv.y * 21.0);
        p.x += height * height * 0.035 * curl;
        p.z += height * height * 0.061 * drift;
        p.y += height * (0.054 * curl + 0.046 * sin(time * 9.8 + uv.y * 31.0));
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: `
      varying float height;
      void main() {
        float t = smoothstep(0.15, 0.92, height);
        vec3 color = mix(vec3(1.0, 0.82, 0.24), vec3(1.0, 0.11, 0.009), t);
        gl_FragColor = vec4(color, 1.0 - smoothstep(0.48, 1.02, height));
        #include <colorspace_fragment>
      }
    `,
  });
  return (dt, frustum, position) => {
    if (position.x < bounds.max.x || position.z < 6 || !frustum.intersectsBox(bounds)) return false;
    time.value += dt;
    return true;
  };
}
