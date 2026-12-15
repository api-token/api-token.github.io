import * as THREE from 'three';

export function webglContext(canvas, alpha) {
  let reason;
  function creationError(event) {
    reason = event.statusMessage;
  }
  canvas.addEventListener('webglcontextcreationerror', creationError);
  try {
    for (const options of [{ alpha, antialias: true }, { alpha, antialias: false }, undefined]) {
      try {
        const gl = canvas.getContext('webgl2', options);
        if (gl) return gl;
      } catch (error) {
        reason = error.message;
      }
      if (options?.antialias) console.warn('Retrying WebGL 2 without antialiasing.', reason || '');
    }
    throw new Error('The browser could not create a WebGL 2 context. ' + (reason || 'Check graphics settings and reload.'));
  } finally {
    canvas.removeEventListener('webglcontextcreationerror', creationError);
  }
}

export function createWebGLRenderer(canvas, alpha = false) {
  const context = webglContext(canvas, alpha);
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha });
  const failed = new Set();
  let reflections =
    renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const shader = renderer.info.programs.find((p) => p.program === program);
    const name = shader?.name || shader?.type || 'unknown';
    console.error('WebGL shader failed', name, gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
    failed.add(name);
  };
  function draw(scene, camera) {
    renderer.render(scene, camera);
    if (!failed.size) return;
    for (const name of failed) {
      if (['EquirectangularToCubeUV', 'CubemapToCubeUV', 'SphericalGaussianBlur'].includes(name)) {
        reflections = false;
        scene.environment = null;
      } else if (!['Landscape', 'Steam', 'TapGrid'].includes(name)) {
        throw new Error('WebGL could not compile or link the ' + name + ' shader.');
      }
    }
    scene.traverse((object) => {
      if (object.name === 'Landscape' && failed.has('Landscape')) object.visible = false;
      const material = object.material;
      if (!failed.has(material?.name)) return;
      if (material.name === 'TapGrid') {
        delete material.onBeforeCompile;
        material.name = '';
        material.needsUpdate = true;
      } else material.visible = false;
    });
    failed.clear();
    renderer.render(scene, camera);
    if (failed.size) throw new Error('WebGL shader fallback failed for ' + [...failed].join(', ') + '.');
  }
  return { renderer, draw, supportsReflections: () => reflections };
}
