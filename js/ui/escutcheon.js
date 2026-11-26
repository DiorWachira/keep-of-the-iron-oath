// The Escutcheon of the Four Wards: a quartered shield that is the map, the
// progress record and the title-screen hero. Fields follow the rule of
// tincture: argent charges on sable, sable charges on Or once fulfilled.
const NS = 'http://www.w3.org/2000/svg';

export const WARDS = [
  {
    id: 'battlements', numeral: 'I', name: 'The Storm-Lashed Battlements', blazon: 'Sable, a tower argent.',
    text: 'Ramparts open to the storm. Kindle the twin beacons on the watchtowers to raise the iron portcullis.',
    x: 8, y: 8, w: 92, h: 96, cx: 54, cy: 58,
    charge: [{ kind: 'fill', d: 'M-14 20V-5h-4v-13h7v6h5v-6h8v6h5v-6h7v13h-4v25H5V10a5 5 0 0 0-10 0v10z' }],
  },
  {
    id: 'crypt', numeral: 'II', name: 'The Flooded Crypts', blazon: 'Sable, three bars wavy argent.',
    text: "Vaulted tombs under black water, haunted by wraiths. The Warden's Gate key rests on the far altar.",
    x: 100, y: 8, w: 92, h: 96, cx: 146, cy: 58,
    charge: [-12, 0, 12].map((y) => ({ kind: 'stroke', w: 4.5, d: `M-24 ${y}q6-7 12 0t12 0t12 0t12 0` })),
  },
  {
    id: 'armory', numeral: 'III', name: 'The Torch-Lit Armory', blazon: 'Sable, two swords in saltire argent.',
    text: 'Racks, anvils and swinging censers. Three rune braziers guard the stair; the carved pillars give their order.',
    x: 8, y: 104, w: 92, h: 124, cx: 60, cy: 146,
    charge: [
      { kind: 'stroke', w: 3.5, d: 'M-16-18L14 16M-12-6l-6 6M10 18l4 4', rot: 0 },
      { kind: 'stroke', w: 3.5, d: 'M16-18L-14 16M12-6l6 6M-10 18l-4 4', rot: 0 },
    ],
  },
  {
    id: 'sanctum', numeral: 'IV', name: 'The High Sanctum', blazon: 'Sable, a lantern argent.',
    text: 'A round hall under a shattered rose window. Vaelen, the Corrupted Warden, kneels at the throne.',
    x: 100, y: 104, w: 92, h: 124, cx: 140, cy: 146,
    charge: [
      { kind: 'stroke', w: 3, d: 'M-4-22a4 4 0 1 1 8 0' },
      { kind: 'fill', d: 'M-12-18h24v5h-24zM-12 14h24v5h-24zM-11-13h3v27h-3zM8-13h3v27H8zM-1.5-13h3v27h-3z' },
      { kind: 'flame', d: 'M0-8c5 6 6 11 0 17c-6-6-5-11 0-17z' },
    ],
  },
];

const SHIELD = 'M8 8H192V112C192 168 150 204 100 226C50 204 8 168 8 112Z';

let uid = 0;

export function createEscutcheon(container, { interactive = false, onSelect = null, onHover = null } = {}) {
  const p = `esc${uid++}`;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 200 232');
  svg.setAttribute('class', 'escutcheon');
  svg.setAttribute('role', interactive ? 'group' : 'img');
  svg.setAttribute('aria-label', 'The Escutcheon of the Four Wards');
  svg.innerHTML = `
    <defs>
      <clipPath id="${p}-clip"><path d="${SHIELD}"/></clipPath>
      <pattern id="${p}-cross" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0H6M0 0V6" stroke="#ffffff" stroke-opacity=".07" stroke-width="1"/></pattern>
      <pattern id="${p}-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".9" fill="#000" fill-opacity=".3"/></pattern>
      <linearGradient id="${p}-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
    </defs>
    <g clip-path="url(#${p}-clip)" class="quarters"></g>
    <path d="${SHIELD}" fill="url(#${p}-sheen)" pointer-events="none"/>
    <path d="M100 8V226M8 104H192" stroke="#0a090c" stroke-width="2" pointer-events="none" clip-path="url(#${p}-clip)"/>
    <path d="${SHIELD}" class="rim"/>
    <path d="${SHIELD}" class="rim-inner" transform="translate(100 117) scale(.965) translate(-100 -117)"/>`;
  const quarters = svg.querySelector('.quarters');
  const wardEls = {};
  for (const w of WARDS) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'ward');
    g.dataset.ward = w.id;
    if (interactive) {
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `${w.numeral}. ${w.name}`);
    }
    const field = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({ x: w.x, y: w.y, width: w.w, height: w.h })) field.setAttribute(k, v);
    field.setAttribute('class', 'ward__field');
    const hatch = field.cloneNode();
    hatch.setAttribute('class', 'ward__hatch');
    hatch.setAttribute('pointer-events', 'none');
    const charge = document.createElementNS(NS, 'g');
    charge.setAttribute('transform', `translate(${w.cx} ${w.cy})`);
    charge.setAttribute('pointer-events', 'none');
    const parts = w.charge.map((c) => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', c.d);
      path.setAttribute('class', 'ward__charge');
      path.dataset.kind = c.kind;
      if (c.kind === 'stroke') { path.setAttribute('fill', 'none'); path.setAttribute('stroke-width', c.w); path.setAttribute('stroke-linecap', 'square'); }
      charge.appendChild(path);
      return path;
    });
    const edge = field.cloneNode();
    edge.setAttribute('class', 'ward__edge');
    edge.setAttribute('x', w.x + 2); edge.setAttribute('y', w.y + 2);
    edge.setAttribute('width', w.w - 4); edge.setAttribute('height', w.h - 4);
    edge.setAttribute('pointer-events', 'none');
    g.append(field, hatch, charge, edge);
    quarters.appendChild(g);
    wardEls[w.id] = { g, field, hatch, parts };
    if (interactive) {
      const hover = () => onHover?.(w);
      g.addEventListener('pointerenter', hover);
      g.addEventListener('focus', hover);
      g.addEventListener('click', () => onSelect?.(w));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(w); } });
    }
  }
  container.replaceChildren(svg);

  /** state per ward: 'sealed' | 'open' | 'fulfilled'; current: ward id. */
  function update(states, current) {
    for (const w of WARDS) {
      const el = wardEls[w.id];
      const s = states[w.id] || 'sealed';
      el.g.dataset.state = s;
      el.g.dataset.current = String(current === w.id);
      let field = '#1c1a21', hatch = `url(#${p}-cross)`, ink = '#dcd8cf', op = 1;
      if (s === 'sealed') { field = '#141217'; ink = '#8a8479'; op = 0.6; }
      if (s === 'fulfilled') { field = '#d8a640'; hatch = `url(#${p}-dots)`; ink = '#0d0c10'; }
      el.field.setAttribute('fill', field);
      el.hatch.setAttribute('fill', hatch);
      for (const part of el.parts) {
        const kind = part.dataset.kind;
        const color = kind === 'flame' ? (s === 'fulfilled' ? '#0d0c10' : '#8c4bb5') : ink;
        if (kind === 'stroke') part.setAttribute('stroke', color);
        else part.setAttribute('fill', color);
        part.setAttribute('opacity', op);
      }
    }
  }
  return { svg, update, wardEls };
}

export function wardStates(progress) {
  const out = {};
  for (const w of WARDS) {
    if (progress.wardFulfilled(w.id)) out[w.id] = 'fulfilled';
    else if (progress.visited.has(w.id)) out[w.id] = 'open';
    else out[w.id] = 'sealed';
  }
  return out;
}

export function describeWard(w, states, current) {
  const s = states[w.id] || 'sealed';
  const status = current === w.id ? 'You stand here.' : s === 'fulfilled' ? 'Fulfilled.' : s === 'open' ? 'Entered, not yet fulfilled.' : 'Sealed: not yet reached.';
  return `<strong>${w.numeral}. ${w.name}</strong><em>${w.blazon}</em> ${w.text} <span class="status">${status}</span>`;
}
