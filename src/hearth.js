import { AdditiveBlending, Box3, ShaderMaterial } from 'three';

// UV.x measures height along each flame. UV.y sets the phase for the whole tongue.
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
      varying float height, facing, glow;
      void main() {
        height = uv.x;
        vec4 p = modelMatrix * vec4(position, 1.0);
        float phase = uv.y * 31.0;
        float pulse = time * (5.6 + 1.3 * sin(phase));
        float rise = pulse - height * 4.0;
        float drift = sin(rise + phase);
        float curl = sin(rise * 1.77 + uv.y * 21.0);
        p.x += height * height * 0.028 * curl;
        p.z += height * height * 0.048 * drift;
        p.y += height * (0.048 * sin(pulse + phase) + 0.021 * drift);
        vec4 view = viewMatrix * p;
        facing = dot(normalize(normalMatrix * normal), normalize(-view.xyz));
        glow = 0.72 + 0.16 * drift + 0.09 * curl;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying float height, facing, glow;
      void main() {
        float t = smoothstep(0.15, 0.92, height);
        vec3 color = mix(vec3(1.0, 0.82, 0.24), vec3(1.0, 0.11, 0.009), t);
        float opacity = smoothstep(0.0, 0.8, facing) * (1.0 - smoothstep(0.36, 1.0, height));
        gl_FragColor = vec4(color, glow * opacity);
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
