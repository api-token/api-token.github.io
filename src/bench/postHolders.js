// The STEP models are Y-up. Each origin is the TR bore axis at the table
// plane, and length ends at the bore mouth (below the knob on UPH1).
export const postHolders = {};

function holder(name, length, origin, depth = length, minimum = 10) {
  return {
    kind: 'holder',
    name,
    origin,
    length,
    depth,
    sockets: [{ x: 0, y: length, z: 0, type: 'clamp', minimum, label: 'Ø12.7 mm clamp' }],
  };
}

// Pedestal forks and close-approach table clamps are external. The TR
// opening goes all the way through, with no threaded socket underneath.
// Where the thumbscrew center is deeper than 10 mm, use it as the minimum.
for (const [code, length, origin, minimum] of [
  ['PH082E', 25.4, [-12.96175, -16.47046, 7.60616]],
  ['PH1E', 30.099, [-7.05638, -15.84632, 2.41182]],
  ['PH1.5E', 42.799, [-56.53569, -7.33888, 18.42746]],
  ['PH2E', 55.499, [-41.58765, -26.79838, 19.44598], 12.7],
  ['PH3E', 80.899, [-2.41015, -47.36408, 4.11638], 12.7],
  ['PH4E', 106.299, [2.2997, -63.99693, 4.30298], 12.7],
  ['PH6E', 157.099, [-9.51656, -80.22028, 4.30378], 12.7],
  ['PH1E/M', 30.099, [0, -17.399, 0]],
  ['PH1.5E/M', 42.799, [0, -23.749, 0]],
  ['PH2E/M', 55.499, [0, -30.099, 0], 12.7],
  ['PH3E/M', 80.899, [0, -42.799, 0], 12.7],
  ['PH4E/M', 106.299, [0, -55.499, 0], 12.7],
  ['PH6E/M', 157.099, [0, -80.899, 0], 12.7],
  ['PH20E/M', 25, [-16.7769, -19.54783, 11.84596]],
  ['PH30E/M', 34.699, [5.63729, -31.17057, 4.61994]],
  ['PH40E/M', 44.699, [-2.71414, -25.68297, 1.90176]],
  ['PH50E/M', 54.699, [-18.0565, -22.59878, 4.50543], 11.9],
  ['PH75E/M', 79.699, [-10.36174, -46.46035, 8.16389], 11.5],
  ['PH100E/M', 104.699, [-6.77755, -40.38856, -6.34484], 11.1],
  ['PH150E/M', 154.699, [4.16918, -83.52336, 0.19924], 10.3],
]) {
  postHolders[code] = {
    ...holder('Pedestal post holder', length, origin, length, minimum),
    pedestal: 'CF',
  };
}

// The open side interrupts the Ø12.8 bore. Use its cylindrical arcs for
// the axis, since the center of the mounting tab is offset from the post.
for (const [code, length, origin, minimum] of [
  ['PH2ET', 50.8, [-41.28801, 7.04601, 2.7458], 12.7],
  ['PH3ET', 76.2, [-16.28793, -29.68807, 5.882], 12.7],
  ['PH50ET/M', 50, [3.66994, -7.89339, -10.55653], 11.9],
  ['PH75ET/M', 75, [5.93119, -28.21667, -6.43474], 11.5],
]) {
  postHolders[code] = holder('Close-approach post holder', length, origin, length, minimum);
}

// The UPH clearance slot runs along +X from the post. Seat a cap screw
// 25 mm from the post axis, inside the 6.74 mm slot on both versions.
for (const [code, length, origin] of [
  ['UPH1', 25.5016, [4.12307, -5.22387, 0]],
  ['UPH1.5', 38.2016, [0, -8.0518, 0]],
  ['UPH2', 51.1556, [2.08475, -6.85954, 0]],
  ['UPH3', 76.3016, [0.19763, -8.0518, 0]],
  ['UPH4', 101.7016, [-15.38481, -8.0518, 0]],
  ['UPH6', 152.5016, [-17.64259, -8.0518, 0]],
  ['UPH1/M', 25.5016, [5.40074, -7.2647, 0]],
  ['UPH1.5/M', 38.2016, [-1.15417, -6.28283, 0]],
  ['UPH2/M', 50.9016, [6.25774, 15.35486, 0]],
  ['UPH3/M', 76.3016, [4.4916, -8.0518, 0]],
  ['UPH4/M', 101.7016, [-24.45022, -8.0518, 0]],
  ['UPH6/M', 152.5016, [-1.34029, -8.0518, 0]],
  ['UPH30/M', 29.9974, [-28.90867, -13.96259, 10.77341]],
  ['UPH40/M', 40.0028, [-28.90867, -18.96529, 10.77341]],
  ['UPH50/M', 50.0028, [-28.90867, -23.96529, 10.77341]],
  ['UPH75/M', 75.0032, [-28.90867, -36.46549, 10.77341]],
  ['UPH100/M', 100.0048, [-28.90867, -48.96629, 10.77341]],
  ['UPH150/M', 150.0048, [-28.90867, -73.96629, 10.77341]],
]) {
  const profile = holder('Universal post holder', length, origin);
  profile.slot = true;
  profile.origin[0] += 25;
  profile.sockets[0].x = -25;
  postHolders[code] = profile;
}
for (const size of ['1', '1.5', '2', '3', '30/M', '40/M', '50/M', '75/M']) {
  postHolders['UPH' + size + '-P5'] = postHolders['UPH' + size];
}

// Translating holders stay at the supplied STEP extension. The usable
// bore ends at the shoulder 7.747 mm (PH2T) or 9.144 mm (PH3T) above base.
for (const [code, length, depth, origin] of [
  ['PH2T', 66.167, 58.42, [0, -64.99388, 0]],
  ['PH2T/M', 66.167, 58.42, [-18.61903, -15.74955, 0]],
  ['PH3T', 83.439, 74.295, [0, -25.4, 0]],
  ['PH3T/M', 83.439, 74.295, [0, -25.4, 0]],
]) {
  postHolders[code] = {
    ...holder('Translating post holder', length, origin, depth),
    base: code.endsWith('/M') ? 'M6' : '1/4-20',
  };
}

// Both RSH sleeves use a Ø25.5 mm flexure bore for straight RS posts.
// Pedestal RSH holders are through-bored. RSHT has a tapped floor.
// Require the shaft to reach at least the flexure screw centerline.
for (const [code, length, origin, minimum, depth] of [
  ['RSH1.5', 38.1, [2.29548, -17.92593, 1.3134], 13.018],
  ['RSH1.5/M', 37.9984, [-34.67841, -6.17927, 9.50866], 12.916],
  ['RSH2', 50.8, [-0.88448, -24.45507, -0.17524], 18.415],
  ['RSH2/M', 50.0126, [-31.06179, -5.8799, 3.31569], 17.628],
  ['RSH3', 76.2, [-2.5562, -39.24981, 2.13004], 18.415],
  ['RSH3/M', 75.0062, [-50.28247, -24.24825, 17.44723], 18.415],
  ['RSH4', 101.6, [-0.95494, -48.19385, -1.26667], 18.415],
  ['RSH4/M', 99.9998, [-84.02208, -38.04984, 36.13761], 16.815],
  ['RSHT1.5', 38.1, [10.40384, 9.57689, 25.55248], 12.319, 31.8],
  ['RSHT1.5/M', 38, [0, 0, 0], 12.319, 32],
  ['RSHT2', 50.8, [0, 0, 0], 18.415, 44.7],
  ['RSHT2/M', 50, [0, 0, 0], 18.415, 43.9],
  ['RSHT3', 76.2, [0, 0, 0], 18.415, 70.1],
  ['RSHT3/M', 75, [0, 0, 0], 18.415, 68.8],
  ['RSHT4', 101.6, [5.19186, -30.67445, -16.49368], 18.415, 95.5],
  ['RSHT4/M', 100, [0, 0, 0], 18.415, 94],
]) {
  const profile = holder('Pillar post holder', length, origin, depth);
  if (depth) profile.base = code.endsWith('/M') ? 'M6' : '1/4-20';
  else profile.pedestal = 'PF';
  profile.sockets[0] = {
    x: 0,
    y: length,
    z: 0,
    type: 'rsClamp',
    label: 'RS flexure clamp',
    minimum,
  };
  postHolders[code] = profile;
}
