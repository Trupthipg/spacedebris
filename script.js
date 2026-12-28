

import * as THREE from 'three';

const $ = id => document.getElementById(id);

const rand = (a, b) => a + Math.random() * (b - a);

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

let objects = [];
let stations = [];
let events = [];
let observations = [];
let risks = [];
let history = [];

let tick = 0;
let elapsed = 0;
let fuel = 100;
let avoided = 0;
let coordCount = 0;
let obsCount = 0;

let running = false;
let timer = null;
let speed = 1;
let selected = null;
let coordData = null;

const names = [
  'AURORA',
  'NOVA',
  'KEPLER',
  'ATLAS',
  'PIONEER',
  'ORION'
];

function makeObject(type, i) {

  let angle = rand(0, Math.PI * 2);

  let radius = type === 'satellite'
    ? rand(2.1, 2.7)
    : rand(2.2, 3.1);

  return {
    id: (type === 'satellite' ? 'SAT-' : 'DEB-')
      + String(i).padStart(3, '0'),

    type,
    angle,
    radius,
    z: rand(-.35, .35),

    speed: rand(.003, .009)
      * (Math.random() < .5 ? -1 : 1),

    x: Math.cos(angle) * radius * 2500,
    y: Math.sin(angle) * radius * 2500,
    zkm: rand(-900, 900),

    vx: rand(-7.5, 7.5),
    vy: rand(-7.5, 7.5),

    confidence: rand(58, 94),
    uncertainty: rand(1, 12),

    lastUpdate: 0,
    history: [],
    status: 'TRACKED'
  };
}

function init() {

  objects = [];

  for (let i = 1; i <= 4; i++) {
    objects.push(makeObject('satellite', i));
  }

  for (let i = 1; i <= 12; i++) {
    objects.push(makeObject('debris', i));
  }

  stations = [
    {
      id: 'RADAR-01',
      name: 'North Array',
      active: true,
      interval: 1,
      last: '—',
      quality: 90
    },
    {
      id: 'RADAR-02',
      name: 'Equatorial Station',
      active: true,
      interval: 2,
      last: '—',
      quality: 83
    },
    {
      id: 'RADAR-03',
      name: 'Southern Array',
      active: true,
      interval: 3,
      last: '—',
      quality: 88
    }
  ];

  events = [];
  observations = [];
  history = [];

  tick = 0;
  elapsed = 0;
  fuel = 100;
  avoided = 0;
  coordCount = 0;
  obsCount = 0;

  coordData = null;
  selected = null;

  addEvent('SYSTEM', 'Synthetic scenario initialized', 'cyan');

  updateRisks();
  renderAll();
}

function addEvent(type, msg, color = 'cyan') {

  events.unshift({
    type,
    msg,
    time: formatTime(elapsed),
    color
  });

  events = events.slice(0, 45);
}

function formatTime(s) {

  let h = Math.floor(s / 3600);
  let m = Math.floor(s % 3600 / 60);
  let sec = Math.floor(s % 60);

  return [h, m, sec]
    .map(v => String(v).padStart(2, '0'))
    .join(':');
}

function labelRisk(v) {

  return v >= 82 ? 'Critical'
    : v >= 62 ? 'High'
    : v >= 36 ? 'Moderate'
    : 'Low';
}

function updateRisks() {

  let sats = objects.filter(o => o.type === 'satellite');
  let debs = objects.filter(o => o.type === 'debris');

  risks = [];

  for (let s of sats) {

    for (let d of debs) {

      let phase = Math.abs(Math.sin(s.angle - d.angle));

      let separation =
        Math.abs(s.radius - d.radius) * 1100
        + phase * 450;

      let uncertainty =
        (s.uncertainty + d.uncertainty) / 2;

      let score = clamp(
        100 - (separation / 24)
        - uncertainty * 1.5
        + rand(-8, 8),
        2,
        98
      );

      if (separation < 430 || score > 42) {

        risks.push({

          a: s.id,
          b: d.id,

          score: Math.round(score),

          category: labelRisk(score),

          time: formatTime(elapsed + rand(120, 2400)),

          confidence: Math.round(
            (s.confidence + d.confidence) / 2
          ),

          separation: Math.round(separation),

          response: score > 62
            ? 'REVIEW REQUIRED'
            : 'MONITOR'
        });
      }
    }
  }

  risks.sort((a, b) => b.score - a.score);

  risks = risks.slice(0, 14);
}

function step() {

  tick++;
  elapsed += 10 * speed;

  let active = stations.filter(s => s.active);

  for (let o of objects) {

    o.angle += o.speed * speed;

    o.x = Math.cos(o.angle) * o.radius * 2500;
    o.y = Math.sin(o.angle) * o.radius * 2500;

    o.zkm = Math.sin(o.angle * .7) * 900;

    o.lastUpdate = elapsed;

    if (
      active.length &&
      tick % Math.max(1, Math.min(...active.map(s => s.interval))) === 0 &&
      Math.random() > .23
    ) {

      let st = active[Math.floor(Math.random() * active.length)];

      let noise = rand(1, st.quality > 85 ? 7 : 15);

      let measurement = o.x + rand(-noise, noise) * 100;

      let gain = clamp(st.quality / 100 * .58, .15, .58);

      o.x = o.x * (1 - gain) + measurement * gain;

      o.uncertainty = clamp(
        o.uncertainty * (1 - gain) + noise * .25,
        .8,
        30
      );

      o.confidence = clamp(
        o.confidence + rand(1, 3.5),
        25,
        99
      );

      st.last = formatTime(elapsed);

      obsCount++;

      observations.unshift({

        time: formatTime(elapsed),
        station: st.id,
        object: o.id,

        quality: Math.round(
          st.quality - rand(0, 12)
        ),

        update: 'FUSED'
      });

      observations = observations.slice(0, 50);
    }
  }

  for (let o of objects) {

    if (Math.random() < .04) {

      o.confidence = clamp(
        o.confidence - rand(1, 4),
        25,
        99
      );

      o.uncertainty = clamp(
        o.uncertainty + rand(.1, 1.5),
        1,
        25
      );
    }

    o.history.push({
      t: tick,
      c: o.confidence
    });

    o.history = o.history.slice(-30);
  }

  updateRisks();

  history.push({

    t: tick,

    r: risks.length
      ? risks[0].score
      : 0,

    c: averageConfidence(),

    fuel: 100 - fuel
  });

  history = history.slice(-40);

  if (tick % 3 === 0) {
    addEvent(
      'TRACKING',
      `${active.length} active stations · ${obsCount} fused observations`
    );
  }

  if (tick % 5 === 0) {
    addEvent(
      'RISK',
      `${risks.length} potential close-approach records recalculated`,
      risks.some(r => r.score > 62) ? 'orange' : 'cyan'
    );
  }

  renderAll();
}

function averageConfidence() {

  return objects.length
    ? Math.round(
        objects.reduce((a, o) => a + o.confidence, 0)
        / objects.length
      )
    : 0;
}

function start() {

  if (running) return;

  running = true;

  $('runStatus').textContent = 'SIMULATION RUNNING';
  $('simPill').textContent = 'RUNNING';

  timer = setInterval(step, 1000 / speed);

  addEvent('CONTROL', 'Simulation started');

  renderActivity();
}

function pause() {

  running = false;

  clearInterval(timer);

  $('runStatus').textContent = 'SIMULATION PAUSED';
  $('simPill').textContent = 'PAUSED';

  addEvent('CONTROL', 'Simulation paused');

  renderActivity();
}

function reset() {

  pause();
  init();
}

function renderActivity() {

  $('activity').innerHTML = events.map(e => `

    <div class="event">

      <div class="eventicon">
        ${e.type === 'RISK'
          ? '⚠'
          : e.type === 'TRACKING'
            ? '⌁'
            : '◈'}
      </div>

      <div>
        <b>${e.type} · ${e.time}</b>
        <p>${e.msg}</p>
      </div>

    </div>

  `).join('') || '<div class="empty">No activity yet.</div>';

  $('eventCount').textContent = events.length + ' events';
}

function renderRisks() {

  let f = $('riskFilter')?.value || 'all';

  let arr = risks.filter(r =>
    f === 'all' ||
    r.category.toLowerCase() === f.toLowerCase()
  );

  $('riskRows').innerHTML = arr.map(r => `

    <tr>
      <td>${r.a}</td>
      <td>${r.b}</td>

      <td>
        <span class="pill ${r.category.toLowerCase()}">
          ${r.category}
        </span>
      </td>

      <td>${r.score}/100</td>
      <td>${r.time}</td>
      <td>${r.confidence}%</td>
      <td>${r.response}</td>
    </tr>

  `).join('') || `
    <tr>
      <td colspan="7" class="empty">
        No records match this filter.
      </td>
    </tr>
  `;

  $('miniRisks').innerHTML = risks.slice(0, 5).map(r => `

    <tr>
      <td>${r.a} / ${r.b}</td>

      <td>
        <span class="pill ${r.category.toLowerCase()}">
          ${r.category}
        </span>
      </td>

      <td>${r.score}</td>
      <td>${r.confidence}%</td>
    </tr>

  `).join('') || `
    <tr>
      <td colspan="4" class="empty">
        No current alerts.
      </td>
    </tr>
  `;
}

function renderObjects() {

  let q = $('objectSearch')?.value.toLowerCase() || '';

  let type = $('typeFilter')?.value || 'all';

  let cf = $('confidenceFilter')?.value || 'all';

  let arr = objects.filter(o =>

    o.id.toLowerCase().includes(q) &&

    (type === 'all' || o.type === type) &&

    (
      cf === 'all' ||
      (cf === 'high' ? o.confidence >= 80 :
       cf === 'medium' ? o.confidence >= 50 && o.confidence < 80 :
       o.confidence < 50)
    )
  );

  $('objectTotal').textContent = arr.length + ' objects';

  $('objectRows').innerHTML = arr.map(o => `

    <tr data-object="${o.id}" style="cursor:pointer">

      <td class="cyan">${o.id}</td>

      <td>
        ${o.type === 'satellite' ? 'Spacecraft' : 'Debris'}
      </td>

      <td>
        ${Math.round(o.x)},
        ${Math.round(o.y)},
        ${Math.round(o.zkm)}
      </td>

      <td>
        ${o.vx.toFixed(2)},
        ${o.vy.toFixed(2)}
      </td>

      <td>${Math.round(o.confidence)}%</td>

      <td>${formatTime(elapsed)}</td>

      <td>
        <span class="pill">${o.status}</span>
      </td>

    </tr>

  `).join('') || `
    <tr>
      <td colspan="7" class="empty">
        No objects found.
      </td>
    </tr>
  `;

  document.querySelectorAll('[data-object]').forEach(tr => {

    tr.onclick = () => selectObject(tr.dataset.object);

  });
}

function selectObject(id) {

  selected = id;

  let o = objects.find(x => x.id === id);

  if (!o) return;

  $('objectDetail').innerHTML = `

    <div class="sectionhead">
      <h2>${o.id} · Object details</h2>
      <span class="pill">${o.type.toUpperCase()}</span>
    </div>

    <div class="detailgrid">

      <div class="detail">
        <small>Estimated position (km)</small>
        <b>
          ${o.x.toFixed(1)},
          ${o.y.toFixed(1)},
          ${o.zkm.toFixed(1)}
        </b>
      </div>

      <div class="detail">
        <small>Estimated velocity (km/s)</small>
        <b>
          ${o.vx.toFixed(2)},
          ${o.vy.toFixed(2)}
        </b>
      </div>

      <div class="detail">
        <small>Tracking confidence</small>
        <b>${o.confidence.toFixed(1)}%</b>
      </div>

      <div class="detail">
        <small>Position uncertainty (illustrative)</small>
        <b>${o.uncertainty.toFixed(2)} units</b>
      </div>

    </div>

    <p class="muted small">
      State history samples: ${o.history.length}.
      Sensor observations:
      ${observations.filter(x => x.object === id).length}.
      Last simulated update: ${formatTime(elapsed)}.
    </p>

    <button id="clearSelect">Clear selection</button>
  `;

  $('clearSelect').onclick = () => {

    $('objectDetail').innerHTML = `
      <div class="empty">
        Select an object above to inspect its estimated state and history.
      </div>
    `;

    selected = null;
  };
}

function renderSensors() {

  $('sensorList').innerHTML = stations.map(s => `

    <div class="sensor">

      <div>
        <b>${s.id}</b>

        <div class="muted small">
          ${s.name} · every ${s.interval} tick(s) · quality ${s.quality}%
        </div>

        <div class="muted small">
          Last observation: ${s.last}
        </div>
      </div>

      <label class="small">

        ${s.active ? 'ONLINE' : 'OFFLINE'}

        <input
          class="switch"
          type="checkbox"
          data-station="${s.id}"
          ${s.active ? 'checked' : ''}
        >

      </label>

    </div>

  `).join('');

  document.querySelectorAll('[data-station]').forEach(el => {

    el.onchange = () => {

      let s = stations.find(x => x.id === el.dataset.station);

      s.active = el.checked;

      addEvent(
        'SENSOR',
        `${s.id} ${s.active ? 'enabled' : 'disabled'}`
      );

      renderSensors();
      renderStats();
    };
  });

  $('obsRows').innerHTML = observations.slice(0, 18).map(o => `

    <tr>
      <td>${o.time}</td>
      <td>${o.station}</td>
      <td>${o.object}</td>
      <td>${o.quality}%</td>
      <td>${o.update}</td>
    </tr>

  `).join('') || `
    <tr>
      <td colspan="5" class="empty">
        Start simulation to generate observations.
      </td>
    </tr>
  `;
}

function renderStats() {

  $('satCount').textContent =
    objects.filter(o => o.type === 'satellite').length;

  $('debrisCount').textContent =
    objects.filter(o => o.type === 'debris').length;

  $('stationCount').textContent =
    stations.filter(s => s.active).length;

  $('alertCount').textContent =
    risks.filter(r => r.score >= 62).length;

  $('confidence').textContent =
    averageConfidence() + '%';

  $('elapsed').textContent = formatTime(elapsed);

  $('ticks').textContent = tick;

  $('fuel').textContent = fuel.toFixed(1) + ' units';

  $('avoided').textContent = avoided;
}

function renderCharts() {

  drawChart(
    'confidenceChart',
    'line',
    ['Confidence'],
    history.map(h => h.t),
    [{
      label: 'Confidence %',
      data: history.map(h => h.c),
      borderColor: '#4de1f2'
    }],
    0,
    100
  );

  drawChart(
    'riskChart',
    'line',
    ['Risk score'],
    history.map(h => h.t),
    [{
      label: 'Highest risk score',
      data: history.map(h => h.r),
      borderColor: '#ffad5c'
    }],
    0,
    100
  );

  drawChart(
    'sensorChart',
    'bar',
    stations.map(s => s.id),
    stations.map(s => s.active ? 100 : 0),
    [{
      label: 'Availability %',
      data: stations.map(s => s.active ? 100 : 0),
      backgroundColor: '#4de1f2'
    }],
    0,
    100
  );

  drawChart(
    'analyticsSensor',
    'bar',
    stations.map(s => s.id),
    stations.map(s => s.active ? 100 : 0),
    [{
      label: 'Availability %',
      data: stations.map(s => s.active ? 100 : 0),
      backgroundColor: '#4de1f2'
    }],
    0,
    100
  );

  drawChart(
    'analyticsRisk',
    'line',
    ['Risk'],
    history.map(h => h.t),
    [{
      label: 'Risk score',
      data: history.map(h => h.r),
      borderColor: '#ffad5c'
    }],
    0,
    100
  );

  drawChart(
    'analyticsConfidence',
    'line',
    ['Confidence'],
    history.map(h => h.t),
    [{
      label: 'Confidence %',
      data: history.map(h => h.c),
      borderColor: '#4de1f2'
    }],
    0,
    100
  );

  drawChart(
    'resourceChart',
    'line',
    ['Resource use'],
    history.map(h => h.t),
    [{
      label: 'Consumed units',
      data: history.map(h => h.fuel),
      borderColor: '#5ee0a0'
    }],
    0,
    100
  );

  if (coordData) {

    drawChart(
      'coordChart',
      'bar',
      ['Resource cost', 'Conflicts'],
      [coordData.ind, coordData.co],
      [
        {
          label: 'Independent',
          data: [coordData.ind, coordData.indConf],
          backgroundColor: '#ffad5c'
        },
        {
          label: 'Coordinated',
          data: [coordData.co, coordData.coConf],
          backgroundColor: '#4de1f2'
        }
      ]
    );
  }
}

let chartInstances = {};

function drawChart(id, type, labels, data, sets, min, max) {

  let el = $(id);

  if (!el) return;

  if (chartInstances[id]) {
    chartInstances[id].destroy();
  }

  let ds = Array.isArray(sets)
    ? sets
    : [{ label: 'Value', data }];

  chartInstances[id] = new Chart(el, {

    type,

    data: {
      labels,

      datasets: ds.map(s => ({
        ...s,
        fill: false,
        tension: .32,
        pointRadius: 2,
        borderWidth: 2
      }))
    },

    options: {

      responsive: true,
      maintainAspectRatio: false,

      plugins: {
        legend: {
          labels: {
            color: '#a9bfd1',
            font: { size: 10 }
          }
        }
      },

      scales: {

        x: {
          ticks: {
            color: '#7892a8',
            maxTicksLimit: 8
          },
          grid: {
            color: '#1b3043'
          }
        },

        y: {
          min,
          max,

          ticks: {
            color: '#7892a8'
          },

          grid: {
            color: '#1b3043'
          }
        }
      }
    }
  });
}

function renderAll() {

  renderStats();
  renderActivity();
  renderRisks();
  renderSensors();
  renderObjects();
  renderCharts();

  $('aCoord').textContent = coordCount;

  $('aSaved').textContent =
    (100 - fuel).toFixed(1);

  $('aObs').textContent = obsCount;
}

function coordinate() {

  let high = risks.filter(r => r.score >= 62);

  let independent = high.length * 5.5;

  let coordinated = high.length
    ? Math.max(4, high.length * 3.1)
    : 0;

  let conflict = Math.max(
    0,
    Math.floor(high.length / 2)
  );

  let prevented = conflict;

  avoided += prevented;

  let saved = Math.max(
    0,
    independent - coordinated
  );

  fuel = clamp(
    fuel - coordinated,
    0,
    100
  );

  coordCount++;

  coordData = {
    ind: independent,
    co: coordinated,
    indConf: conflict,
    coConf: 0
  };

  $('indCost').textContent =
    independent.toFixed(1) + ' units';

  $('coordCost').textContent =
    coordinated.toFixed(1) + ' units';

  $('conflicts').textContent = conflict;

  $('efficiency').textContent =
    (independent
      ? Math.round(saved / independent * 100)
      : 100) + '%';

  $('coordExplain').innerHTML = `

    <b class="green">Shared decision selected.</b>

    <p>
      There are ${high.length} high-priority simulated alerts.
      Independent agents would make ${high.length} separate
      abstract responses, with an estimated ${conflict}
      overlapping decisions. The coordination layer groups
      related alerts and selects a shared response policy.
    </p>

    <p>
      Estimated resource use: ${coordinated.toFixed(1)}
      units coordinated versus ${independent.toFixed(1)}
      units independently. ${prevented} potential duplicate
      decisions avoided. These are illustrative policy costs,
      not real maneuver values.
    </p>
  `;

  addEvent(
    'COORDINATION',
    `Shared policy completed · ${prevented} duplicate decisions prevented`
  );

  renderAll();
}

function drawScene() {

  const canvas = $('space');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true
  });

  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 2)
  );

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    45,
    1,
    .1,
    100
  );

  camera.position.set(0, 0, 9);

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 48, 48),

    new THREE.MeshPhongMaterial({
      color: 0x145b91,
      emissive: 0x061c38,
      shininess: 25,
      wireframe: false
    })
  );

  scene.add(earth);

  const wire = new THREE.Mesh(
    new THREE.SphereGeometry(1.27, 32, 32),

    new THREE.MeshBasicMaterial({
      color: 0x3d9bd0,
      wireframe: true,
      transparent: true,
      opacity: .16
    })
  );

  scene.add(wire);

  scene.add(
    new THREE.AmbientLight(0x9abbd7, 1.6)
  );

  let light = new THREE.PointLight(0x80dfff, 3);

  light.position.set(4, 3, 5);

  scene.add(light);

  const satGroup = new THREE.Group();
  const debGroup = new THREE.Group();

  scene.add(satGroup, debGroup);

  let stars = new THREE.BufferGeometry();
  let verts = [];

  for (let i = 0; i < 500; i++) {

    verts.push(
      rand(-9, 9),
      rand(-5, 5),
      rand(-8, -2)
    );
  }

  stars.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(verts, 3)
  );

  scene.add(
    new THREE.Points(
      stars,
      new THREE.PointsMaterial({
        color: 0x8aaac3,
        size: .018
      })
    )
  );

  function resize() {

    let w = canvas.clientWidth;
    let h = canvas.clientHeight;

    renderer.setSize(w, h, false);

    camera.aspect = w / h;

    camera.updateProjectionMatrix();
  }

  resize();

  window.addEventListener('resize', resize);

  let drag = false;
  let lastX = 0;
  let lastY = 0;

  canvas.onpointerdown = e => {

    drag = true;

    lastX = e.clientX;
    lastY = e.clientY;
  };

  window.onpointerup = () => drag = false;

  canvas.onpointermove = e => {

    if (drag) {

      earth.rotation.y +=
        (e.clientX - lastX) * .005;

      earth.rotation.x +=
        (e.clientY - lastY) * .005;

      wire.rotation.copy(earth.rotation);

      lastX = e.clientX;
      lastY = e.clientY;
    }
  };

  canvas.onwheel = e => {

    camera.position.z = clamp(
      camera.position.z + e.deltaY * .004,
      4,
      14
    );
  };

  function animate() {

    requestAnimationFrame(animate);

    if (!drag) {

      earth.rotation.y += .0008;
      wire.rotation.y += .0008;
    }

    satGroup.clear();
    debGroup.clear();

    for (let o of objects) {

      let pos = new THREE.Vector3(
        Math.cos(o.angle) * o.radius * .78,
        Math.sin(o.angle) * o.radius * .78,
        o.z
      );

      let mesh = new THREE.Mesh(

        new THREE.SphereGeometry(
          o.type === 'satellite' ? .055 : .027,
          10,
          10
        ),

        new THREE.MeshBasicMaterial({
          color: o.type === 'satellite'
            ? 0x4de1f2
            : 0xffad5c
        })
      );

      mesh.position.copy(pos);

      if (o.id === selected) {
        mesh.scale.setScalar(2);
      }

      (
        o.type === 'satellite'
          ? satGroup
          : debGroup
      ).add(mesh);
    }

    renderer.render(scene, camera);
  }

  animate();
}

function navigate(page) {

  document.querySelectorAll('.page').forEach(p => {

    p.classList.toggle(
      'active',
      p.id === page
    );
  });

  document.querySelectorAll('[data-page]').forEach(b => {

    b.classList.toggle(
      'active',
      b.dataset.page === page
    );
  });

  let titles = {

    overview: 'Mission overview',

    simulation: 'Simulation control center',

    risks: 'Collision-risk assessment',

    coordination: 'Multi-satellite coordination',

    sensors: 'Sensor network',

    objects: 'Object explorer',

    analytics: 'Analytics & reports',

    learn: 'How the system works'
  };

  $('pageTitle').textContent =
    titles[page] || 'Mission overview';
}

document.querySelectorAll('[data-page]').forEach(b => {

  b.onclick = () => navigate(b.dataset.page);

});

document.querySelectorAll('[data-goto]').forEach(b => {

  b.onclick = () => navigate(b.dataset.goto);

});

$('quickStart').onclick = () => {

  start();

  $('quickStart').textContent = 'Ⅱ Running';
};

$('start').onclick = start;

$('resume').onclick = start;

$('pause').onclick = pause;

$('reset').onclick = reset;

$('speed').onchange = () => {

  speed = Number($('speed').value);

  if (running) {

    pause();
    start();
  }
};

$('newScenario').onclick = () => {

  pause();

  init();

  addEvent(
    'SYSTEM',
    'New randomized synthetic scenario generated'
  );

  renderAll();
};

$('addDebris').onclick = () => {

  let n = objects.filter(
    o => o.type === 'debris'
  ).length + 1;

  objects.push(
    makeObject('debris', n)
  );

  addEvent(
    'SYSTEM',
    'Added synthetic debris object DEB-' + String(n).padStart(3, '0')
  );

  updateRisks();
  renderAll();
};

$('addSat').onclick = () => {

  let n = objects.filter(
    o => o.type === 'satellite'
  ).length + 1;

  objects.push(
    makeObject('satellite', n)
  );

  addEvent(
    'SYSTEM',
    'Added synthetic spacecraft SAT-' + String(n).padStart(3, '0')
  );

  updateRisks();
  renderAll();
};

$('riskFilter').onchange = renderRisks;

$('refreshRisk').onclick = () => {

  updateRisks();

  addEvent(
    'RISK',
    'Risk assessment manually recalculated'
  );

  renderAll();
};

$('coordinate').onclick = coordinate;

$('objectSearch').oninput = renderObjects;

$('typeFilter').onchange = renderObjects;

$('confidenceFilter').onchange = renderObjects;

$('report').onclick = () => {

  let text = `ORBITAL NETWORK — SIMULATION REPORT

Generated: ${new Date().toLocaleString()}

NOTICE: Synthetic educational simulation only.

INITIAL/FINAL CONDITIONS

Spacecraft: ${objects.filter(o => o.type === 'satellite').length}

Debris: ${objects.filter(o => o.type === 'debris').length}

Elapsed simulated time: ${formatTime(elapsed)}

Ticks: ${tick}

TRACKING

Average confidence: ${averageConfidence()}%

Observations fused: ${obsCount}

Active sensors: ${stations.filter(s => s.active).length}

RISK EVENTS

Current risk records: ${risks.length}

High/Critical records: ${risks.filter(r => r.score >= 62).length}

COORDINATION

Coordinated analyses: ${coordCount}

Duplicate decisions avoided: ${avoided}

Illustrative resource remaining: ${fuel.toFixed(1)} units

This report is generated from synthetic application state.
Risk scores are not certified collision probabilities and
resource values are illustrative.`;

  let blob = new Blob(
    [text],
    { type: 'text/plain' }
  );

  let url = URL.createObjectURL(blob);

  let a = document.createElement('a');

  a.href = url;

  a.download = 'orbital-simulation-report.txt';

  a.click();

  URL.revokeObjectURL(url);

  $('reportPreview').textContent =
    `Report generated: ${objects.length} objects, ${obsCount} observations, ${risks.length} risk records, ${coordCount} coordination runs.`;
};

init();

drawScene();
