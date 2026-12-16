import { Box3, Frustum, Group, Matrix4, Raycaster, Vector3 } from 'three';
import { lightHearth } from './hearth.js';

const radius = 0.25;
const inside = (x, z, left, back, right, front) =>
  x > left - radius && x < right + radius && z > back - radius && z < front + radius;

function doubleDoors(model, label, names, alongX) {
  const leaves = names.map((name) => model.getObjectByName(name));
  const [left, right] = leaves;
  if (!left || !right) throw new Error('The model is missing the ' + label + '. Reload to get the latest model.');
  const reach = left.position.distanceTo(right.position) / 2;
  const center = left.position.clone().lerp(right.position, 0.5);
  center.y = 1.6;
  return {
    leaves, label, center,
    progress: 0,
    target: 0,
    apply(t) {
      const angle = (alongX ? -1 : 1) * t * Math.PI / 2;
      left.rotation.y = angle;
      right.rotation.y = -angle;
    },
    blocks(x, z, t) {
      // Reflect across the centre seam and rotate the walker into the nearer
      // leaf's local frame. Include the grip, which projects beyond the panels.
      const c = Math.cos(t * Math.PI / 2), s = Math.sin(t * Math.PI / 2);
      const dx = reach - Math.abs(alongX ? x - center.x : z - center.z);
      const dz = alongX ? z - center.z : x - center.x;
      const u = dx * c + dz * s, v = dz * c - dx * s;
      return inside(u, v, 0, -0.104, reach, 0.07) ||
        inside(u, v, reach - 0.12, -0.168, reach - 0.03, 0.14);
    },
  };
}

function pocketDoor(leaf) {
  const [x0, z0, x1, z1, dx, dz] = leaf.userData.slide;
  const label = {
    MainDoor: 'bedroom', GuestDoor: 'guest room', BathDoor: 'bathroom',
    LaundryDoor: 'laundry', PowderDoor: 'powder room',
  }[leaf.name];
  const open = Number(leaf.name === 'MainDoor' || leaf.name === 'GuestDoor');
  leaf.position.set(dx * open, 0, dz * open);
  return {
    leaves: [leaf],
    label,
    center: new Vector3((x0 + x1) / 2, 1.6, (z0 + z1) / 2),
    progress: open,
    target: open,
    apply(t) {
      leaf.position.set(dx * t, 0, dz * t);
    },
    blocks(x, z, t) {
      return inside(x - t * dx, z - t * dz, x0, z0, x1, z1);
    },
  };
}

const ease = (t) => t * t * (3 - 2 * t);

export function createHouse(room, load, invalidate) {
  const bounds = room.getObjectByName('Architecture').userData.obstacles.slice();
  const entrance = doubleDoors(room, 'lab doors', ['WestDoor', 'EastDoor'], true);
  const doors = [entrance];
  // The two wings meet the lab at this opening. Keep the leaves available on
  // either side of it and skip the far interior when the viewer turns away.
  const opening = new Box3(new Vector3(-1.5, 0, 5.8), new Vector3(1.5, 3.35, 6.15));
  const frustum = new Frustum();
  const projection = new Matrix4();
  const interior = new Group();
  interior.add(...room.children.filter((obj) => !entrance.leaves.includes(obj)));
  room.add(interior);
  const windows = [];
  const mirrors = [];
  let house, loading, failed, nearby, fire, clock, showerTray;
  const projected = new Vector3();
  const raycaster = new Raycaster();
  const candidates = [], leaves = [], hits = [];

  async function toggle(door = nearby) {
    if (!door || loading) return;
    if (!house) {
      loading = true;
      invalidate();
      try {
        const model = await load();
        const layout = model.getObjectByName('Walls').userData;
        const porch = doubleDoors(model, 'porch doors', ['NorthDoor', 'SouthDoor'], false);
        const sliders = model.children.filter((obj) => obj.userData.slide).map(pocketDoor);
        fire = lightHearth(model);
        bounds.push(...layout.obstacles);
        const hour = model.getObjectByName('ClockHour');
        if (hour) {
          const { x, z } = hour.position;
          clock = {
            hour,
            minute: model.getObjectByName('ClockMinute'),
            pendulum: model.getObjectByName('ClockPendulum'),
            dial: new Box3(new Vector3(-0.21, -0.5, -0.09), new Vector3(0.21, 0.21, 0.04)).translate(hour.position),
            // The clock hangs above the console, inside its collision footprint.
            console: bounds.findIndex((left, i) => i % 4 === 0 && x > left && x < bounds[i + 2] &&
              z > bounds[i + 1] && z < bounds[i + 3]),
            sliders,
            seconds: 0,
          };
        }
        showerTray = layout.showerTray;
        for (let i = 0; i < layout.windows.length; i += 6) {
          windows.push(new Box3(
            new Vector3().fromArray(layout.windows, i),
            new Vector3().fromArray(layout.windows, i + 3),
          ));
        }
        doors.push(porch, ...sliders);
        for (const mirror of model.children) {
          if (!mirror.isReflector) continue;
          const door = sliders.find(({ center }) => inside(center.x, center.z, ...mirror.userData.mirrorRoom));
          mirrors.push({ mirror, door, glass: new Box3().setFromObject(mirror) });
        }
        house = model;
        room.add(house);
      } catch (error) {
        console.warn('Could not load the house', error);
        failed = true;
        return;
      } finally {
        loading = false;
        invalidate();
      }
    }
    door.waiting = false;
    door.target = 1 - door.target;
    invalidate();
  }

  function doorFor(obj) {
    for (; obj && obj !== room; obj = obj.parent) {
      const door = doors.find((d) => d.leaves.includes(obj));
      if (door) return door;
    }
  }

  function tap(obj) {
    const door = doorFor(obj);
    if (!door) return false;
    toggle(door);
    return true;
  }

  function behindWall(x, z, center, ignore) {
    const dx = center.x - x || 1e-9, dz = center.z - z || 1e-9;
    for (let i = 0; i < bounds.length; i += 4) {
      if (i === ignore) continue;
      const x1 = (bounds[i] - x) / dx, x2 = (bounds[i + 2] - x) / dx;
      const z1 = (bounds[i + 1] - z) / dz, z2 = (bounds[i + 3] - z) / dz;
      if (Math.max(0, Math.min(x1, x2), Math.min(z1, z2)) < Math.min(1, Math.max(x1, x2), Math.max(z1, z2)))
        return true;
    }
    return false;
  }

  function floorHeight(x, z) {
    if (!showerTray) return 0;
    const [left, back, right, front, rim, slope] = showerTray;
    if (x < left || x > right || z < back || z > front) return 0;
    return rim - (front - z) * slope;
  }

  function blocked(x, z) {
    for (let i = 0; i < bounds.length; i += 4) {
      if (inside(x, z, bounds[i], bounds[i + 1], bounds[i + 2], bounds[i + 3])) return true;
    }
    return doors.some((door) => door.blocks(x, z, ease(door.progress)));
  }

  // A moving door waits for a person in its path. Sweep in short steps even
  // for reduced motion so an instantaneous close cannot pass through them.
  function animate(dt, position, reduced) {
    let changed = false;
    for (const door of doors) {
      if (door.progress === door.target) continue;
      const delta = (door.target ? 1 : -1) * Math.min(
        Math.abs(door.target - door.progress), reduced ? 1 : dt / 0.85,
      );
      const steps = Math.ceil(Math.abs(delta) * 24);
      const wasWaiting = door.waiting;
      door.waiting = false;
      for (let i = 1; i <= steps; i++) {
        if (door.blocks(position.x, position.z, ease(door.progress + delta * i / steps))) {
          door.waiting = true;
          break;
        }
      }
      if (door.waiting) {
        // Refresh the prompt once, even when the walker is standing still.
        if (!wasWaiting) invalidate();
        continue;
      }
      door.progress += delta;
      door.apply(ease(door.progress));
      changed = true;
    }
    return changed;
  }

  function firstLeaf(distance = Infinity) {
    raycaster.far = distance;
    hits.length = 0;
    return raycaster.intersectObjects(leaves, true, hits)[0];
  }

  function facingDoor(camera, inLab) {
    const { x, z } = camera.position;
    candidates.length = leaves.length = 0;
    for (const door of doors) {
      if (door !== entrance && inLab) continue;
      if (door.center.distanceTo(camera.position) > (door.leaves.length === 2 ? 4.5 : 2.25)) continue;
      candidates.push(door);
      for (const leaf of door.leaves) {
        // Animation runs before the renderer updates the world matrices.
        leaf.updateWorldMatrix(true, true);
        leaves.push(leaf);
      }
    }
    if (!candidates.length) return;

    raycaster.ray.origin.copy(camera.position);
    camera.getWorldDirection(raycaster.ray.direction);
    const hit = firstLeaf();
    if (hit && !behindWall(x, z, hit.point)) return doorFor(hit.object);
    return facingOpening(camera);
  }

  function facingOpening(camera) {
    const { x, z } = camera.position;
    let best, bestAim = Infinity;
    for (const door of candidates) {
      projected.copy(door.center).project(camera);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) continue;
      const aim = projected.x ** 2 + projected.y ** 2;
      if (aim >= bestAim || behindWall(x, z, door.center)) continue;
      if (candidates.length > 1) {
        raycaster.ray.lookAt(door.center);
        const blocker = firstLeaf(door.center.distanceTo(camera.position));
        if (blocker && doorFor(blocker.object) !== door) continue;
      }
      bestAim = aim;
      best = door;
    }
    return best;
  }

  function seesVanity({ mirror, door, glass }, x, z) {
    if (z <= mirror.position.z || !frustum.intersectsBox(glass)) return false;
    const [left, back, right, front] = mirror.userData.mirrorRoom;
    if (x >= left && x <= right) return z >= back && z <= front;
    if (!door?.progress) return false;

    const leaf = door.leaves[0];
    const jamb = leaf.userData.slide[3];
    const projectToDoor = (edge) => z + (mirror.position.z - z) * (door.center.x - x) / (edge - x);
    const a = projectToDoor(glass.min.x), b = projectToDoor(glass.max.x);
    const start = Math.max(jamb + leaf.position.z, Math.min(a, b));
    const end = Math.min(jamb, Math.max(a, b));
    return start < end && !behindWall(x, z, projected.set(door.center.x, 0, (start + end) / 2));
  }

  function seesClock(camera) {
    const { x, z } = camera.position;
    const center = clock.hour.position;
    if (z <= center.z || !frustum.intersectsBox(clock.dial) || behindWall(x, z, center, clock.console)) return false;
    leaves.length = 0;
    for (const { leaves: [leaf] } of clock.sliders) {
      leaf.updateWorldMatrix(true, true);
      leaves.push(leaf);
    }
    raycaster.ray.origin.copy(camera.position);
    raycaster.ray.lookAt(center);
    return !firstLeaf(center.distanceTo(camera.position));
  }

  function update(camera, button, hint) {
    const { x, z } = camera.position;
    const inLab = x > -6 && z < 6;
    camera.updateMatrixWorld();
    const showingHint = hint && !hint.hidden;
    if (house || showingHint) {
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seesEntrance = frustum.intersectsBox(opening);
      if (showingHint && seesEntrance) hint.hidden = true;
      if (house) house.visible = !inLab || (entrance.progress > 0 && seesEntrance);
      interior.visible = inLab || (z >= 6 && seesEntrance);
      if (clock) clock.visible = !inLab && seesClock(camera);
      for (const vanity of mirrors) vanity.mirror.visible = !inLab && seesVanity(vanity, x, z);
    }
    const facing = facingDoor(camera, inLab);
    nearby = facing ?? doors.find((door) => door.waiting);
    button.hidden = !nearby;
    if (nearby) {
      const label = loading ? 'Opening house…' : !house && failed ? 'Retry opening house' :
        facing?.waiting ? 'Step clear of door' :
        (nearby.target ? 'Close ' : 'Open ') + nearby.label;
      if (button.firstElementChild.textContent !== label) button.firstElementChild.textContent = label;
    }
    return house?.visible ? windows : undefined;
  }

  function flicker(dt, position) {
    if (!house?.visible) return false;
    const burning = fire?.(dt, frustum, position);
    if (!clock?.visible) return burning;
    clock.seconds += dt;
    clock.minute.rotation.z = -clock.seconds * Math.PI / 1800;
    clock.hour.rotation.z = clock.minute.rotation.z / 12;
    clock.pendulum.rotation.z = 0.08 * Math.sin(clock.seconds * Math.sqrt(9.81 / 0.41));
    return true;
  }

  return { toggle, tap, blocked, floorHeight, animate, update, flicker };
}
