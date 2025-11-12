/* Gantt Renderer - pure browser, no build tools needed */

function parseInlineConfig() {
  const el = document.getElementById('gantt-config');
  if (!el) return null;
  try {
    return JSON.parse(el.textContent);
  } catch (e) {
    console.error('Failed to parse inline config:', e);
    return null;
  }
}

async function loadConfig() {
  const inline = parseInlineConfig();
  if (inline) return inline;
  try {
    const res = await fetch('./config.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.statusText);
    return await res.json();
  } catch (e) {
    console.error('Could not load config.json. Falling back to default.', e);
    return getDefaultConfig();
  }
}

function getDefaultConfig() {
  return {
    title: 'Gantt Chart',
    scale: { mode: 'index', columns: 9 },
    lanes: [ { id: 'lane', label: 'LANE' } ],
    tasks: [ { id:'t1', label:'Sample', laneId:'lane', start:1, end:3, color:'blue' } ]
  };
}

function validateConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') throw new Error('Invalid config');
  if (!cfg.scale || !cfg.scale.mode) throw new Error('Missing scale.mode');
  if (!Array.isArray(cfg.lanes)) throw new Error('lanes must be an array');
  if (!Array.isArray(cfg.tasks)) throw new Error('tasks must be an array');
}

// ==== Date helpers (for date-mode) ====
function parseISO(d) { return new Date(d); }
function diffInUnits(a, b, unit) {
  const ms = a.getTime() - b.getTime();
  const day = 24*60*60*1000;
  switch (unit) {
    case 'day': return Math.floor(ms / day);
    case 'week': return Math.floor(ms / (7*day));
    case 'month': {
      return (a.getFullYear() - b.getFullYear()) * 12 + (a.getMonth() - b.getMonth());
    }
    case 'quarter': {
      const qa = a.getFullYear()*4 + Math.floor(a.getMonth()/3);
      const qb = b.getFullYear()*4 + Math.floor(b.getMonth()/3);
      return qa - qb;
    }
    default: return Math.floor(ms / (7*day));
  }
}
function addUnits(date, unit, n) {
  const d = new Date(date);
  switch (unit) {
    case 'day': d.setDate(d.getDate() + n); return d;
    case 'week': d.setDate(d.getDate() + 7*n); return d;
    case 'month': d.setMonth(d.getMonth() + n); return d;
    case 'quarter': d.setMonth(d.getMonth() + 3*n); return d;
    default: return d;
  }
}

function buildScale(cfg) {
  const s = cfg.scale;
  if (s.mode === 'index') {
    const n = Number(s.columns) || 1;
    const labels = Array.isArray(s.headerLabels) && s.headerLabels.length === n
      ? s.headerLabels
      : Array.from({length:n}, (_,i)=>`W${i+1}`);
    return { columns: n, labels, toCol: (x)=>x };
  }
  if (s.mode === 'date') {
    const unit = s.unit || 'week';
    const start = parseISO(s.startDate);
    const end = parseISO(s.endDate);
    if (!(start instanceof Date) || !(end instanceof Date) || isNaN(start) || isNaN(end)) {
      throw new Error('Invalid startDate/endDate');
    }
    const diff = diffInUnits(end, start, unit);
    const columns = diff + 1; // inclusive of end unit
    const labels = Array.from({length: columns}, (_,i)=>formatLabel(addUnits(start, unit, i), unit, s.labelFormat));
    // col for a date d is 1 + floor(diffInUnits(d,start,unit))
    const toCol = (date) => 1 + Math.floor(diffInUnits(parseISO(date), start, unit));
    return { columns, labels, toCol, unit, start };
  }
  throw new Error(`Unknown scale.mode: ${s.mode}`);
}

function formatLabel(date, unit, fmt) {
  if (!fmt) {
    if (unit === 'week') return `W${getWeekNumber(date)}`;
    if (unit === 'month') return date.toLocaleString(undefined, { month: 'short' });
    if (unit === 'quarter') return `Q${Math.floor(date.getMonth()/3)+1}`;
    return date.toLocaleDateString();
  }
  // simple formatter: replace tokens {n} for sequence; fall back to locale
  return date.toLocaleDateString();
}

function getWeekNumber(d) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
  return Math.ceil((((date - yearStart) / 86400000) + 1)/7);
}

function setTimelineTemplate(root, n) {
  // Build a repeat(n, 1fr) CSS value and attach to CSS variable
  const tpl = `repeat(${n}, 1fr)`;
  root.style.setProperty('--timeline-template', tpl);
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

function render(cfg) {
  validateConfig(cfg);
  const container = document.getElementById('gantt-chart-container');
  container.innerHTML = '';

  const titleEl = createEl('div', 'gantt-title', cfg.title || 'Gantt Chart');
  container.appendChild(titleEl);

  const scale = buildScale(cfg);

  const gridEl = createEl('div', 'gantt-grid');
  setTimelineTemplate(gridEl, scale.columns);

  // Header row: top-left blank cell
  gridEl.appendChild(createEl('div', 'gantt-header gantt-header-label'));
  // Header cells
  for (let i=0;i<scale.columns;i++) {
    const h = createEl('div', 'gantt-header', String(scale.labels[i] ?? `W${i+1}`));
    gridEl.appendChild(h);
  }

  // Lanes and tasks
  const tasksByLane = new Map();
  for (const lane of cfg.lanes) tasksByLane.set(lane.id, []);
  for (const t of cfg.tasks) {
    if (!tasksByLane.has(t.laneId)) tasksByLane.set(t.laneId, []);
    tasksByLane.get(t.laneId).push(t);
  }

  for (const lane of cfg.lanes) {
    // Swimlane row
    gridEl.appendChild(createEl('div', 'gantt-row-label swimlane', lane.label));
    const swimArea = createEl('div', 'gantt-bar-area swimlane');
    addVerticals(swimArea, scale.columns);
    gridEl.appendChild(swimArea);

    // Task rows for this lane
    const laneTasks = (tasksByLane.get(lane.id) || []).slice().sort((a,b)=>{
      const sa = taskStartCol(a, scale, cfg.scale.mode);
      const sb = taskStartCol(b, scale, cfg.scale.mode);
      return sa - sb;
    });

    for (const t of laneTasks) {
      // Label
      gridEl.appendChild(createEl('div', 'gantt-row-label task', t.label));

      // Bar area
      const area = createEl('div', 'gantt-bar-area task');
      addVerticals(area, scale.columns);

      const { startCol, endCol } = taskCols(t, scale, cfg.scale.mode);
      const bar = createEl('div', 'gantt-bar');
      bar.setAttribute('data-color', t.color || 'blue');
      bar.style.gridColumn = `${startCol} / ${endCol}`; // end exclusive
      bar.title = t.notes || t.label;
      area.appendChild(bar);

      gridEl.appendChild(area);
    }
  }

  container.appendChild(gridEl);
  addExportListener();
}

function addVerticals(area, n) {
  for (let i=1;i<=n;i++) {
    const cell = document.createElement('span');
    cell.setAttribute('data-col', i);
    area.appendChild(cell);
  }
}

function taskStartCol(t, scale, mode) {
  if (mode === 'index') return t.start;
  // date mode
  return scale.toCol(t.start);
}

function taskCols(t, scale, mode) {
  if (mode === 'index') {
    return { startCol: Number(t.start), endCol: Number(t.end) };
  }
  // date mode: treat end as inclusive; convert to exclusive column
  const startCol = scale.toCol(t.start);
  const endColExclusive = scale.toCol(t.end) + 1;
  return { startCol, endCol: endColExclusive };
}

function addExportListener() {
  const exportBtn = document.getElementById('export-png-btn');
  const chartContainer = document.getElementById('gantt-chart-container');
  if (!exportBtn || !chartContainer) return;

  exportBtn.addEventListener('click', async () => {
    exportBtn.textContent = 'Exporting...';
    exportBtn.disabled = true;
    try {
      const canvas = await html2canvas(chartContainer, { useCORS: true, logging: false });
      const link = document.createElement('a');
      link.download = 'gantt-chart.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      exportBtn.textContent = 'Export as PNG';
      exportBtn.disabled = false;
    }
  });
}

// Boot
window.addEventListener('DOMContentLoaded', async () => {
  const cfg = await loadConfig();
  render(cfg);
});
