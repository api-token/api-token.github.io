import { Box3, Vector3 } from 'three';

const radius = 0.25;
const inside = (x, z, left, back, right, front) =>
  x > left - radius && x < right + radius && z > back - radius && z < front + radius;

function labDoors(room) {
  const leaves = ['WestDoor', 'EastDoor'].map((name) => room.getObjectByName(name));
  const hinge = leaves[1].position;
  return {
    leaves,
    label: 'lab doors',
    center: new Vector3(0, 1.6, hinge.z),
    progress: 0,
    target: 0,
    apply(t) {
      leaves[0].rotation.y = -t * Math.PI / 2;
      leaves[1].rotation.y = t * Math.PI / 2;
    },
    blocks(x, z, t) {
      // Reflect across the centre seam and rotate the walker into the nearer
      // leaf's local frame. Include the grip, which projects beyond the panels.
      const c = Math.cos(t * Math.PI / 2), s = Math.sin(t * Math.PI / 2);
      const dx = hinge.x - Math.abs(x), dz = z - hinge.z;
      const u = dx * c + dz * s, v = dz * c - dx * s;
      return inside(u, v, 0, -0.104, hinge.x, 0.044) ||
        inside(u, v, hinge.x - 0.12, -0.168, hinge.x - 0.03, 0.108);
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
  const entrance = labDoors(room);
  const doors = [entrance];
  const windows = [];
  let house, loading, failed, nearby;
  const projected = new Vector3();

  async function toggle(door = nearby) {
    if (!door || loading) return;
    if (!house) {
      loading = true;
      invalidate();
      try {
        const model = await load();
        const layout = model.getObjectByName('Walls').userData;
        bounds.push(...layout.obstacles);
        for (let i = 0; i < layout.windows.length; i += 6) {
          windows.push(new Box3(
            new Vector3().fromArray(layout.windows, i),
            new Vector3().fromArray(layout.windows, i + 3),
          ));
        }
        for (const obj of model.children) {
          if (obj.userData.slide) doors.push(pocketDoor(obj));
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

  function tap(obj) {
    for (; obj && obj !== room; obj = obj.parent) {
      const door = doors.find((d) => d.leaves.includes(obj));
      if (door) {
        toggle(door);
        return true;
      }
    }
    return false;
  }

  // Test the line to the centre of the opening against the solid walls.
  // This keeps the prompt out of adjacent rooms and around blind corners.
  function behindWall(x, z, center) {
    for (let i = 0; i < bounds.length; i += 4) {
      const dx = center.x - x || 1e-9, dz = center.z - z || 1e-9;
      const x1 = (bounds[i] - x) / dx, x2 = (bounds[i + 2] - x) / dx;
      const z1 = (bounds[i + 1] - z) / dz, z2 = (bounds[i + 3] - z) / dz;
      if (Math.max(0, Math.min(x1, x2), Math.min(z1, z2)) < Math.min(1, Math.max(x1, x2), Math.max(z1, z2)))
        return true;
    }
    return false;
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
      door.waiting = false;
      for (let i = 1; i <= steps; i++) {
        if (door.blocks(position.x, position.z, ease(door.progress + delta * i / steps))) {
          door.waiting = true;
          break;
        }
      }
      if (door.waiting) continue;
      door.progress += delta;
      door.apply(ease(door.progress));
      changed = true;
    }
    return changed;
  }

  function update(camera, button) {
    const { x, z } = camera.position;
    const inLab = x > -6 && z < 6;
    if (house) house.visible = !inLab || entrance.progress > 0;
    camera.updateMatrixWorld();
    nearby = null;
    let bestAim = Infinity;
    for (const door of doors) {
      if (door !== entrance && inLab) continue;
      const d = door.center.distanceTo(camera.position);
      if (d > (door === entrance ? 4.5 : 2.25)) continue;
      projected.copy(door.center).project(camera);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || Math.abs(projected.z) > 1) continue;
      const aim = projected.x ** 2 + projected.y ** 2;
      if (aim >= bestAim || behindWall(x, z, door.center)) continue;
      bestAim = aim;
      nearby = door;
    }
    button.hidden = !nearby;
    if (nearby) {
      const label = loading ? 'Opening house…' : !house && failed ? 'Retry opening house' :
        nearby.waiting ? 'Step clear of door' :
        (nearby.target ? 'Close ' : 'Open ') + nearby.label;
      if (button.firstElementChild.textContent !== label) button.firstElementChild.textContent = label;
    }
    return house?.visible ? windows : undefined;
  }

  return { toggle, tap, blocked, animate, update };
}
