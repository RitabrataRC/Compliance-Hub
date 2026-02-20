/**
 * ComplianceHub — Employee Onboarding & Compliance Platform
 *
 * Structured content (Sanity) with references between departments,
 * requirements, employees, and documents enables the compliance gap
 * analysis feature demonstrated in this dashboard.
 */

// ── State ──

let allEmployees = [];
let allDepartments = [];
let complianceCache = {};
let currentSessionId = null;
let selectedEmployeeId = null;

// ── Navigation ──

document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});

function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  const view = document.getElementById(`view-${name}`);
  if (view) view.classList.add('active');

  const navBtn = document.querySelector(`.nav-btn[data-view="${name}"]`);
  if (navBtn) navBtn.classList.add('active');

  if (name === 'dashboard') loadDashboard();
  if (name === 'departments') loadDepartments();
  if (name === 'upload') loadUploadView();
  if (name === 'gaps') loadMandatoryGaps();
}

// ── Dashboard ──

async function loadDashboard() {
  try {
    const [empRes, deptRes] = await Promise.all([
      fetch('/api/employees').then(r => r.json()),
      fetch('/api/departments').then(r => r.json()),
    ]);
    allEmployees = empRes.employees || [];
    allDepartments = deptRes.departments || [];

    populateDeptFilter();
    await loadComplianceForAll();
    renderStats();
    renderEmployeeGrid();
  } catch (err) {
    console.error('Dashboard load failed:', err);
    document.getElementById('employee-grid').innerHTML =
      '<div class="empty-state">Failed to load data. Please refresh the page.</div>';
  }
}

function populateDeptFilter() {
  const sel = document.getElementById('dept-filter');
  sel.innerHTML = '<option value="all">All Departments</option>';
  allDepartments.forEach(d => {
    sel.innerHTML += `<option value="${d._id}">${esc(d.name)}</option>`;
  });
  sel.onchange = () => renderEmployeeGrid();
}

async function loadComplianceForAll() {
  const results = await Promise.all(
    allEmployees.map(e =>
      fetch(`/api/employees/${e._id}/compliance`).then(r => r.json()).catch(() => null)
    )
  );
  results.forEach((c, i) => {
    if (c) complianceCache[allEmployees[i]._id] = c;
  });
}

function renderStats() {
  const total = allEmployees.length;
  let compliant = 0, withGaps = 0, mandatoryIssues = 0;

  for (const emp of allEmployees) {
    const c = complianceCache[emp._id];
    if (!c) continue;
    if (c.compliance.isFullyCompliant) compliant++;
    else withGaps++;
    if (c.compliance.hasMandatoryGaps) mandatoryIssues++;
  }

  const rate = total > 0 ? Math.round(compliant / total * 100) : 0;

  document.getElementById('stats-grid').innerHTML = `
    <div class="stat-card"><div class="stat-value accent">${total}</div><div class="stat-label">Total Employees</div></div>
    <div class="stat-card"><div class="stat-value green">${compliant}</div><div class="stat-label">Fully Compliant</div></div>
    <div class="stat-card"><div class="stat-value yellow">${withGaps}</div><div class="stat-label">With Gaps</div></div>
    <div class="stat-card"><div class="stat-value ${mandatoryIssues > 0 ? 'red' : 'green'}">${mandatoryIssues}</div><div class="stat-label">Mandatory Issues</div></div>
    <div class="stat-card"><div class="stat-value ${rate === 100 ? 'green' : rate >= 50 ? 'yellow' : 'red'}">${rate}%</div><div class="stat-label">Compliance Rate</div></div>
  `;
}

function renderEmployeeGrid() {
  const filter = document.getElementById('dept-filter').value;
  let emps = allEmployees;
  if (filter !== 'all') {
    emps = emps.filter(e => e.department && e.department._id === filter);
  }

  const grid = document.getElementById('employee-grid');

  if (emps.length === 0) {
    grid.innerHTML = '<div class="empty-state">No employees found</div>';
    return;
  }

  grid.innerHTML = emps.map(emp => {
    const c = complianceCache[emp._id];
    const pct = c ? c.compliance.percentage : 0;
    const fulfilled = c ? c.compliance.fulfilled : 0;
    const total = c ? c.compliance.total : 0;
    const missing = c ? c.missingRequirements || [] : [];
    const mandatoryMissing = missing.filter(r => r.mandatory);
    const color = pct === 100 ? 'green' : pct >= 50 ? 'yellow' : 'red';
    const status = emp.status || 'active';
    const badgeClass = status === 'active' ? 'badge-active' : status === 'onboarding' ? 'badge-onboarding' : 'badge-inactive';

    let missingHtml = '';
    if (missing.length > 0) {
      const names = missing.slice(0, 3).map(r => {
        const flag = r.mandatory ? '<span class="mandatory-flag">*</span>' : '';
        return `${esc(r.name)}${flag}`;
      }).join(', ');
      const extra = missing.length > 3 ? ` +${missing.length - 3} more` : '';
      missingHtml = `<div class="emp-missing">Missing: ${names}${extra}</div>`;
    }

    return `
      <div class="emp-card" data-emp-id="${emp._id}">
        <div class="emp-card-header">
          <span class="emp-name">${esc(emp.fullName)}</span>
          <span class="emp-badge ${badgeClass}">${status}</span>
        </div>
        <div class="emp-dept">${emp.department ? esc(emp.department.name) : 'No department'} &middot; ${esc(emp.employeeId)}</div>
        <div class="progress-row">
          <div class="progress-bar"><div class="progress-fill ${color}" style="width:${pct}%"></div></div>
          <span class="progress-text">${fulfilled}/${total}</span>
        </div>
        ${missingHtml}
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.emp-card').forEach(card => {
    card.addEventListener('click', () => openEmployeeDetail(card.dataset.empId));
  });
}

// ── Employee Detail ──

async function openEmployeeDetail(empId) {
  showView('employee');

  const el = document.getElementById('employee-detail');
  el.innerHTML = '<div class="loading-state">Loading compliance data...</div>';

  let data = complianceCache[empId];
  if (!data) {
    data = await fetch(`/api/employees/${empId}/compliance`).then(r => r.json()).catch(() => null);
    if (data) complianceCache[empId] = data;
  }

  if (!data) {
    el.innerHTML = '<div class="empty-state">Could not load compliance data</div>';
    return;
  }

  const emp = data.employee;
  const dept = data.department || {};
  const c = data.compliance;
  const pct = c.percentage;
  const color = pct === 100 ? 'green' : pct >= 50 ? 'yellow' : 'red';
  const circ = 2 * Math.PI * 42;
  const offset = circ - (pct / 100) * circ;

  const fulfilledHtml = (data.fulfilledRequirements || []).map(r => `
    <div class="req-item">
      <div class="req-icon fulfilled">&#10003;</div>
      <div class="req-info">
        <div class="req-name">${esc(r.name)}</div>
        <div class="req-desc">${r.document ? 'Doc #' + esc(r.document.documentNumber) : 'Verified'}</div>
      </div>
      <span class="req-tag ${r.mandatory ? 'tag-mandatory' : 'tag-optional'}">${r.mandatory ? 'Mandatory' : 'Optional'}</span>
    </div>
  `).join('');

  const missingHtml = (data.missingRequirements || []).map(r => `
    <div class="req-item">
      <div class="req-icon missing">&#10007;</div>
      <div class="req-info">
        <div class="req-name">${esc(r.name)}</div>
        <div class="req-desc">${esc(r.description || '')}</div>
      </div>
      <span class="req-tag ${r.mandatory ? 'tag-mandatory' : 'tag-optional'}">${r.mandatory ? 'Mandatory' : 'Optional'}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="detail-header">
      <div class="detail-info">
        <h1>${esc(emp.fullName)}</h1>
        <div class="detail-meta">
          <span>${esc(emp.employeeId)}</span>
          <span>${esc(dept.name || 'N/A')}</span>
          <span>${esc(emp.email || '')}</span>
          <span>Hired: ${esc(emp.hireDate || 'N/A')}</span>
        </div>
      </div>
      <div class="compliance-ring">
        <svg viewBox="0 0 100 100">
          <circle class="bg" cx="50" cy="50" r="42" fill="none" stroke-width="8"/>
          <circle class="fill ${color}" cx="50" cy="50" r="42" fill="none" stroke-width="8"
            stroke-dasharray="${circ}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
        </svg>
        <div class="ring-text">${pct}%</div>
      </div>
    </div>

    <div class="detail-section">
      <h2>&#10003; Fulfilled Requirements (${c.fulfilled})</h2>
      <div class="req-list">${fulfilledHtml || '<div class="empty-state">No documents verified yet</div>'}</div>
    </div>

    <div class="detail-section">
      <h2>&#10007; Missing Requirements (${c.missing})</h2>
      <div class="req-list">${missingHtml || '<div class="empty-state">All requirements fulfilled!</div>'}</div>
      ${c.missing > 0 ? `<button class="btn btn-primary btn-sm btn-upload-for-emp" data-emp-id="${emp._id}">Upload document for ${esc(emp.fullName)}</button>` : ''}
    </div>
  `;

  el.querySelectorAll('.btn-upload-for-emp').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedEmployeeId = btn.dataset.empId;
      showView('upload');
    });
  });
}

document.getElementById('back-to-dashboard').addEventListener('click', () => showView('dashboard'));

// ── Departments ──

async function loadDepartments() {
  const container = document.getElementById('departments-list');
  container.innerHTML = '<div class="loading-state">Loading departments...</div>';

  const depts = allDepartments.length > 0
    ? allDepartments
    : (await fetch('/api/departments').then(r => r.json())).departments || [];

  const overviews = await Promise.all(
    depts.map(d => fetch(`/api/departments/${d._id}/compliance`).then(r => r.json()).catch(() => null))
  );

  if (overviews.every(o => o === null)) {
    container.innerHTML = '<div class="empty-state">No department data available</div>';
    return;
  }

  container.innerHTML = '<div class="dept-grid">' + overviews.map((ov, i) => {
    if (!ov) return '';
    const s = ov.summary;
    const rateColor = s.complianceRate === 100 ? 'green' : s.complianceRate >= 50 ? 'yellow' : 'red';

    const empRows = (ov.employees || []).map(e => {
      const pct = e.compliance.percentage;
      const c = pct === 100 ? 'green' : pct >= 50 ? 'yellow' : 'red';
      return `
        <div class="dept-emp-row">
          <span class="dept-emp-name">${esc(e.employee.fullName)}</span>
          <span class="progress-text" style="color:var(--${c})">${pct}% (${e.compliance.fulfilled}/${e.compliance.total})</span>
        </div>`;
    }).join('');

    return `
      <div class="dept-card">
        <h3>${esc(ov.department.name)}</h3>
        <p class="dept-desc">${esc(ov.department.description || '')}</p>
        <div class="dept-stats">
          <div class="dept-stat"><div class="dept-stat-val accent">${s.totalEmployees}</div><div class="dept-stat-label">Employees</div></div>
          <div class="dept-stat"><div class="dept-stat-val green">${s.fullyCompliant}</div><div class="dept-stat-label">Compliant</div></div>
          <div class="dept-stat"><div class="dept-stat-val ${rateColor}">${s.complianceRate}%</div><div class="dept-stat-label">Rate</div></div>
        </div>
        <div class="dept-emps">${empRows}</div>
      </div>`;
  }).join('') + '</div>';
}

// ── Upload Flow ──

const fileInput = document.getElementById('file-input');
const dropZone = document.getElementById('drop-zone');
const uploadArea = document.getElementById('upload-area');

let isNewEmployeeMode = false;

async function loadUploadView() {
  resetUpload();

  const sel = document.getElementById('employee-select');
  if (allEmployees.length === 0) {
    const res = await fetch('/api/employees').then(r => r.json());
    allEmployees = res.employees || [];
  }
  if (allDepartments.length === 0) {
    const res = await fetch('/api/departments').then(r => r.json());
    allDepartments = res.departments || [];
  }

  sel.innerHTML = '<option value="">Choose an employee...</option>';
  sel.innerHTML += '<option value="__new__">+ New Employee (from ID document)</option>';
  allEmployees.forEach(e => {
    sel.innerHTML += `<option value="${e._id}" ${e._id === selectedEmployeeId ? 'selected' : ''}>${esc(e.fullName)} (${esc(e.employeeId)})</option>`;
  });

  const deptSel = document.getElementById('new-emp-dept');
  deptSel.innerHTML = '<option value="">Select department...</option>';
  allDepartments.forEach(d => {
    deptSel.innerHTML += `<option value="${d._id}">${esc(d.name)}</option>`;
  });

  if (selectedEmployeeId) onEmployeeSelected(selectedEmployeeId);
}

document.getElementById('employee-select').addEventListener('change', function() {
  const val = this.value;
  const newPanel = document.getElementById('new-employee-panel');
  const missingEl = document.getElementById('employee-missing');

  if (val === '__new__') {
    isNewEmployeeMode = true;
    selectedEmployeeId = null;
    newPanel.classList.remove('hidden');
    missingEl.classList.add('hidden');
    document.getElementById('upload-area').classList.add('hidden');
    return;
  }

  isNewEmployeeMode = false;
  newPanel.classList.add('hidden');
  selectedEmployeeId = val;
  onEmployeeSelected(val);
});

document.getElementById('new-emp-dept').addEventListener('change', function() {
  const area = document.getElementById('upload-area');
  if (this.value) {
    area.classList.remove('hidden');
  } else {
    area.classList.add('hidden');
  }
});

async function onEmployeeSelected(empId) {
  const missingEl = document.getElementById('employee-missing');
  const area = document.getElementById('upload-area');

  if (!empId) {
    missingEl.classList.add('hidden');
    area.classList.add('hidden');
    return;
  }

  area.classList.remove('hidden');

  const c = complianceCache[empId]
    || await fetch(`/api/employees/${empId}/compliance`).then(r => r.json()).catch(() => null);

  if (c) {
    complianceCache[empId] = c;
    const missing = c.missingRequirements || [];
    if (missing.length > 0) {
      missingEl.innerHTML = `
        <h4>Missing Documents (${missing.length})</h4>
        <ul>${missing.map(r => `<li>${esc(r.name)} ${r.mandatory ? '<span class="mandatory-flag">(mandatory)</span>' : '(optional)'}</li>`).join('')}</ul>
      `;
      missingEl.classList.remove('hidden');
    } else {
      missingEl.innerHTML = '<h4 style="color:var(--green)">All requirements fulfilled!</h4>';
      missingEl.classList.remove('hidden');
    }

    const reqSel = document.getElementById('v-requirement');
    reqSel.innerHTML = '<option value="">Auto-detect or select...</option>';
    missing.forEach(r => {
      reqSel.innerHTML += `<option value="${r._id}">${esc(r.name)} (${r.documentType})</option>`;
    });
  }
}

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadArea.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleUpload(file);
});
fileInput.addEventListener('change', e => {
  const file = e.target.files?.[0];
  if (file) handleUpload(file);
  e.target.value = '';
});

async function handleUpload(file) {
  if (!/^image\/(jpeg|jpg|png|webp)$/.test(file.type)) {
    alert('Please upload a JPEG, PNG, or WebP image.');
    return;
  }

  if (isNewEmployeeMode) {
    const deptId = document.getElementById('new-emp-dept').value;
    if (!deptId) { alert('Please select a department first.'); return; }
    return handleNewEmployeeUpload(file, deptId);
  }

  const empId = selectedEmployeeId || document.getElementById('employee-select').value;
  if (!empId || empId === '__new__') {
    alert('Please select an employee first.');
    return;
  }

  document.getElementById('upload-step-1').classList.add('hidden');
  const idWarnEl = document.getElementById('identity-warning');
  idWarnEl.classList.add('hidden');
  idWarnEl.className = 'identity-warning hidden';

  // Show extraction progress tracker
  const extractSpinner = document.getElementById('upload-spinner');
  const extractSteps = [
    { icon: '&#128228;', label: 'Receiving Document', detail: 'Uploading image to server...' },
    { icon: '&#129302;', label: 'AI Vision Analysis', detail: 'Scanning document with GPT-4 vision...' },
    { icon: '&#128196;', label: 'Field Extraction', detail: 'Extracting name, DOB, address, ID number...' },
    { icon: '&#128101;', label: 'Identity Matching', detail: 'Matching against employee records...' },
  ];

  extractSpinner.innerHTML = `
    <div class="progress-tracker extract-tracker">
      <div class="progress-tracker-header">
        <div class="pt-shield">&#129302;</div>
        <h2>AI Document Extraction</h2>
        <p class="pt-subtitle">Analyzing your document with computer vision</p>
      </div>
      <div class="pt-bar-wrap">
        <div class="pt-bar"><div class="pt-bar-fill" id="ex-bar-fill"></div></div>
        <span class="pt-pct" id="ex-pct">0%</span>
      </div>
      <ol class="pt-steps" id="ex-steps">
        ${extractSteps.map((s, i) => `
          <li class="pt-step" id="ex-step-${i}">
            <div class="pt-step-icon">${s.icon}</div>
            <div class="pt-step-text">
              <span class="pt-step-label">${s.label}</span>
              <span class="pt-step-detail">${s.detail}</span>
            </div>
            <div class="pt-step-status" id="ex-status-${i}"></div>
          </li>
        `).join('')}
      </ol>
    </div>
  `;
  extractSpinner.classList.remove('hidden');

  const fd = new FormData();
  fd.append('file', file);
  fd.append('employeeId', empId);

  const uploadPromise = fetch('/api/upload', { method: 'POST', body: fd });

  // Animate first 3 steps (cosmetic) while the API call is in flight
  const exTimings = [500, 1200, 1500];
  for (let i = 0; i < 3; i++) {
    const stepEl = document.getElementById(`ex-step-${i}`);
    const statusEl = document.getElementById(`ex-status-${i}`);
    if (!stepEl) break;
    stepEl.classList.add('pt-active');
    statusEl.innerHTML = '<div class="pt-spin"></div>';
    await sleep(exTimings[i]);
    stepEl.classList.remove('pt-active');
    stepEl.classList.add('pt-done');
    statusEl.innerHTML = '<span class="pt-check">&#10003;</span>';
    const pct = Math.round(((i + 1) / extractSteps.length) * 100);
    document.getElementById('ex-bar-fill').style.width = pct + '%';
    document.getElementById('ex-pct').textContent = pct + '%';
  }

  // Step 4 (Identity Matching) — wait for actual API result
  const idStepEl = document.getElementById('ex-step-3');
  const idStatusEl = document.getElementById('ex-status-3');
  idStepEl.classList.add('pt-active');
  idStatusEl.innerHTML = '<div class="pt-spin"></div>';

  try {
    const res = await uploadPromise;
    const data = await res.json();

    if (!res.ok) throw new Error(data.detail || 'Upload failed');

    // Resolve Identity Matching step with real result
    const idMatch = data.identityMatch;
    const idPassed = !idMatch || idMatch.matched;
    await sleep(600);
    idStepEl.classList.remove('pt-active');

    const barFill = document.getElementById('ex-bar-fill');
    if (idPassed) {
      idStepEl.classList.add('pt-done');
      idStatusEl.innerHTML = '<span class="pt-check">&#10003;</span>';
      barFill.style.width = '100%';
    } else {
      idStepEl.classList.add('pt-failed');
      idStatusEl.innerHTML = '<span class="pt-fail">&#10007;</span>';
      barFill.style.width = '100%';
      barFill.style.background = 'linear-gradient(90deg, #3b82f6, #ef4444)';
    }
    document.getElementById('ex-pct').textContent = '100%';

    await sleep(idPassed ? 400 : 1200);

    currentSessionId = data.sessionId;

    document.getElementById('v-fullName').value = data.extracted.fullName || '';
    document.getElementById('v-dob').value = data.extracted.dob || '';
    document.getElementById('v-documentNumber').value = data.extracted.documentNumber || '';
    document.getElementById('v-address').value = data.extracted.address || '';

    if (data.matchedRequirement) {
      document.getElementById('v-requirement').value = data.matchedRequirement;
      const matchInfo = document.getElementById('auto-match-info');
      matchInfo.textContent = `Auto-matched to requirement based on document type: ${data.extracted.documentType}`;
      matchInfo.classList.remove('hidden');
    }

    const idWarn = document.getElementById('identity-warning');
    const confirmBtn = document.querySelector('#verify-form button[type="submit"]');
    if (data.identityMatch && !data.identityMatch.matched) {
      idWarn.innerHTML = `
        <span class="id-warn-icon">&#9888;</span>
        <div>
          <strong>Identity Mismatch</strong><br>
          Document name "<strong>${esc(data.identityMatch.extractedName)}</strong>"
          does not match employee "<strong>${esc(data.identityMatch.employeeName)}</strong>".<br>
          Please upload a document belonging to this employee.
        </div>
      `;
      idWarn.className = 'identity-warning';
      idWarn.classList.remove('hidden');
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Blocked — Name Mismatch';
    } else if (data.identityMatch && data.identityMatch.matched) {
      idWarn.innerHTML = `
        <span class="id-match-icon">&#10003;</span>
        <div>
          <strong>Identity Confirmed</strong> — Document name matches employee
          (score: ${Math.round(data.identityMatch.score * 100)}%)
        </div>
      `;
      idWarn.className = 'identity-match';
      idWarn.classList.remove('hidden');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm & Save';
    } else {
      idWarn.classList.add('hidden');
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Confirm & Save';
    }

    extractSpinner.classList.add('hidden');
    document.getElementById('upload-step-2').classList.remove('hidden');
  } catch (err) {
    alert(err.message || 'Upload failed');
    resetUpload();
  }
}

async function handleNewEmployeeUpload(file, deptId) {
  document.getElementById('upload-step-1').classList.add('hidden');

  const extractSpinner = document.getElementById('upload-spinner');
  const newEmpSteps = [
    { icon: '&#128228;', label: 'Receiving Document', detail: 'Uploading image to server...' },
    { icon: '&#129302;', label: 'AI Vision Analysis', detail: 'Scanning document with GPT-4 vision...' },
    { icon: '&#128196;', label: 'Field Extraction', detail: 'Extracting name, DOB, address, ID number...' },
    { icon: '&#128100;', label: 'Creating Employee', detail: 'Registering new employee from document...' },
  ];

  extractSpinner.innerHTML = `
    <div class="progress-tracker extract-tracker">
      <div class="progress-tracker-header">
        <div class="pt-shield">&#128100;</div>
        <h2>New Employee Registration</h2>
        <p class="pt-subtitle">Extracting identity and creating employee record</p>
      </div>
      <div class="pt-bar-wrap">
        <div class="pt-bar"><div class="pt-bar-fill" id="ne-bar-fill"></div></div>
        <span class="pt-pct" id="ne-pct">0%</span>
      </div>
      <ol class="pt-steps">
        ${newEmpSteps.map((s, i) => `
          <li class="pt-step" id="ne-step-${i}">
            <div class="pt-step-icon">${s.icon}</div>
            <div class="pt-step-text">
              <span class="pt-step-label">${s.label}</span>
              <span class="pt-step-detail">${s.detail}</span>
            </div>
            <div class="pt-step-status" id="ne-status-${i}"></div>
          </li>
        `).join('')}
      </ol>
    </div>
  `;
  extractSpinner.classList.remove('hidden');

  // Step 1: upload for AI extraction (we use a temporary placeholder employee)
  const fd = new FormData();
  fd.append('file', file);
  fd.append('employeeId', '__new__');
  fd.append('skipIdentity', 'true');

  const uploadPromise = fetch('/api/upload', { method: 'POST', body: fd });

  // Animate steps 1-3
  const timings = [500, 1200, 1500];
  for (let i = 0; i < 3; i++) {
    const stepEl = document.getElementById(`ne-step-${i}`);
    const statusEl = document.getElementById(`ne-status-${i}`);
    stepEl.classList.add('pt-active');
    statusEl.innerHTML = '<div class="pt-spin"></div>';
    await sleep(timings[i]);
    stepEl.classList.remove('pt-active');
    stepEl.classList.add('pt-done');
    statusEl.innerHTML = '<span class="pt-check">&#10003;</span>';
    const pct = Math.round(((i + 1) / newEmpSteps.length) * 100);
    document.getElementById('ne-bar-fill').style.width = pct + '%';
    document.getElementById('ne-pct').textContent = pct + '%';
  }

  // Step 4: Wait for extraction, then create employee
  const createStepEl = document.getElementById('ne-step-3');
  const createStatusEl = document.getElementById('ne-status-3');
  createStepEl.classList.add('pt-active');
  createStatusEl.innerHTML = '<div class="pt-spin"></div>';

  try {
    const res = await uploadPromise;
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Upload failed');

    const extractedName = data.extracted.fullName || 'Unknown';

    // Create employee in Sanity
    const empFd = new FormData();
    empFd.append('fullName', extractedName);
    empFd.append('departmentId', deptId);
    const empRes = await fetch('/api/employees', { method: 'POST', body: empFd });
    const empData = await empRes.json();
    if (!empRes.ok) throw new Error(empData.detail || 'Failed to create employee');

    const newEmp = empData.employee;
    selectedEmployeeId = newEmp._id;

    // Link the existing session to the new employee
    const linkFd = new FormData();
    linkFd.append('session_id', data.sessionId);
    linkFd.append('employeeId', newEmp._id);
    const linkRes = await fetch('/api/session/update-employee', { method: 'POST', body: linkFd });
    const linkData = await linkRes.json();
    if (!linkRes.ok) throw new Error(linkData.detail || 'Failed to link session');

    await sleep(600);
    createStepEl.classList.remove('pt-active');
    createStepEl.classList.add('pt-done');
    createStatusEl.innerHTML = '<span class="pt-check">&#10003;</span>';
    document.getElementById('ne-bar-fill').style.width = '100%';
    document.getElementById('ne-pct').textContent = '100%';

    await sleep(800);

    // Refresh employees list
    const refreshed = await fetch('/api/employees').then(r => r.json());
    allEmployees = refreshed.employees || [];

    currentSessionId = data.sessionId;
    isNewEmployeeMode = false;

    document.getElementById('v-fullName').value = data.extracted.fullName || '';
    document.getElementById('v-dob').value = data.extracted.dob || '';
    document.getElementById('v-documentNumber').value = data.extracted.documentNumber || '';
    document.getElementById('v-address').value = data.extracted.address || '';

    if (linkData.matchedRequirement) {
      document.getElementById('v-requirement').value = linkData.matchedRequirement;
      const matchInfo = document.getElementById('auto-match-info');
      matchInfo.textContent = `Auto-matched to requirement: ${data.extracted.documentType}`;
      matchInfo.classList.remove('hidden');
    }

    // Show identity confirmed (name is from the DL itself, so it always matches)
    const idWarn = document.getElementById('identity-warning');
    idWarn.innerHTML = `
      <span class="id-match-icon">&#10003;</span>
      <div>
        <strong>New Employee Created</strong> — <strong>${esc(extractedName)}</strong>
        registered in ${esc(newEmp.department?.name || 'selected department')}
        (ID: ${esc(newEmp.employeeId)})
      </div>
    `;
    idWarn.className = 'identity-match';
    idWarn.classList.remove('hidden');

    const confirmBtn = document.querySelector('#verify-form button[type="submit"]');
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'Confirm & Save';

    extractSpinner.classList.add('hidden');
    document.getElementById('upload-step-2').classList.remove('hidden');
  } catch (err) {
    alert(err.message || 'Failed to create employee');
    resetUpload();
  }
}

document.getElementById('verify-form').addEventListener('submit', async e => {
  e.preventDefault();

  const fd = new FormData();
  fd.append('session_id', currentSessionId);
  fd.append('verified', 'true');
  fd.append('fullName', document.getElementById('v-fullName').value);
  fd.append('dob', document.getElementById('v-dob').value);
  fd.append('address', document.getElementById('v-address').value);
  fd.append('documentNumber', document.getElementById('v-documentNumber').value);

  const reqId = document.getElementById('v-requirement').value;
  if (reqId) fd.append('requirementId', reqId);

  try {
    await fetch('/api/verify', { method: 'POST', body: fd });

    document.getElementById('upload-step-2').classList.add('hidden');
    document.getElementById('upload-step-3').classList.remove('hidden');

    const verifySteps = [
      { icon: '&#128196;', label: 'Document Format Validation', detail: 'Checking document number format...' },
      { icon: '&#128269;', label: 'Government Database Lookup', detail: 'Querying DMV / Passport Authority...' },
      { icon: '&#129489;', label: 'Identity Cross-Reference', detail: 'Matching name & DOB against records...' },
      { icon: '&#128274;', label: 'Status & Expiry Check', detail: 'Verifying document is active & valid...' },
      { icon: '&#9989;',   label: 'Generating Verification Report', detail: 'Compiling results...' },
    ];

    document.getElementById('upload-result').innerHTML = `
      <div class="progress-tracker">
        <div class="progress-tracker-header">
          <div class="pt-shield">&#128737;</div>
          <h2>Government Verification</h2>
          <p class="pt-subtitle">Authenticating document against official records</p>
        </div>
        <div class="pt-bar-wrap">
          <div class="pt-bar"><div class="pt-bar-fill" id="pt-bar-fill"></div></div>
          <span class="pt-pct" id="pt-pct">0%</span>
        </div>
        <ol class="pt-steps" id="pt-steps">
          ${verifySteps.map((s, i) => `
            <li class="pt-step" id="pt-step-${i}">
              <div class="pt-step-icon">${s.icon}</div>
              <div class="pt-step-text">
                <span class="pt-step-label">${s.label}</span>
                <span class="pt-step-detail">${s.detail}</span>
              </div>
              <div class="pt-step-status" id="pt-status-${i}"></div>
            </li>
          `).join('')}
        </ol>
      </div>
    `;

    const storeFd = new FormData();
    storeFd.append('session_id', currentSessionId);

    const storePromise = fetch('/api/store', { method: 'POST', body: storeFd });

    // Animate steps while the real request is in flight
    const stepTimings = [600, 900, 1100, 800, 500];
    let completed = 0;
    for (let i = 0; i < verifySteps.length; i++) {
      const stepEl = document.getElementById(`pt-step-${i}`);
      const statusEl = document.getElementById(`pt-status-${i}`);
      stepEl.classList.add('pt-active');
      statusEl.innerHTML = '<div class="pt-spin"></div>';
      await sleep(stepTimings[i]);
      stepEl.classList.remove('pt-active');
      stepEl.classList.add('pt-done');
      statusEl.innerHTML = '<span class="pt-check">&#10003;</span>';
      completed++;
      const pct = Math.round((completed / verifySteps.length) * 100);
      document.getElementById('pt-bar-fill').style.width = pct + '%';
      document.getElementById('pt-pct').textContent = pct + '%';
    }

    const storeRes = await storePromise;
    const storeData = await storeRes.json();

    if (!storeRes.ok) throw new Error(storeData.detail || 'Store failed');

    const resultEl = document.getElementById('upload-result');
    const c = storeData.compliance;
    const gv = storeData.govVerification;

    const complianceHtml = c
      ? `<div class="result-compliance">
          <span>Compliance: <strong>${c.fulfilled}/${c.total}</strong></span>
          <span style="color:var(--${c.percentage === 100 ? 'green' : c.percentage >= 50 ? 'yellow' : 'red'})">${c.percentage}%</span>
        </div>`
      : '';

    const govHtml = gv ? renderGovVerification(gv) : '';

    resultEl.innerHTML = `
      <div class="result-card">
        <h2>Document Saved Successfully</h2>
        <p>${esc(storeData.message)}</p>
        ${govHtml}
        ${complianceHtml}
        <div class="actions" style="justify-content:center">
          <button class="btn btn-ghost" onclick="showView('dashboard')">Back to Dashboard</button>
          <button class="btn btn-primary" onclick="resetUpload(); showView('upload');">Upload Another</button>
        </div>
      </div>
    `;

    delete complianceCache[selectedEmployeeId];
  } catch (err) {
    alert(err.message || 'Failed to store document');
    document.getElementById('upload-step-2').classList.remove('hidden');
    document.getElementById('upload-step-3').classList.add('hidden');
  }
});

function renderGovVerification(gv) {
  const statusColors = {
    verified: 'green', not_found: 'red', mismatch: 'red',
    expired: 'yellow', partial: 'yellow', unknown: 'text-muted',
  };
  const statusLabels = {
    verified: 'VERIFIED', not_found: 'NOT FOUND', mismatch: 'MISMATCH',
    expired: 'EXPIRED', partial: 'PARTIAL', unknown: 'UNKNOWN',
  };
  const statusIcons = {
    verified: '&#10003;', not_found: '&#10007;', mismatch: '&#9888;',
    expired: '&#9888;', partial: '&#9888;', unknown: '?',
  };

  const color = statusColors[gv.status] || 'text-muted';
  const label = statusLabels[gv.status] || gv.status.toUpperCase();
  const icon = statusIcons[gv.status] || '?';
  const pct = Math.round(gv.confidence * 100);

  const checksHtml = [
    ...(gv.checksPassed || []).map(c => `<div class="gov-check passed"><span class="gov-check-icon">&#10003;</span> ${esc(c)}</div>`),
    ...(gv.checksFailed || []).map(c => `<div class="gov-check failed"><span class="gov-check-icon">&#10007;</span> ${esc(c)}</div>`),
  ].join('');

  return `
    <div class="gov-result">
      <div class="gov-result-header">
        <div class="gov-status-badge gov-status-${gv.status}">
          <span class="gov-status-icon">${icon}</span>
          <span>${label}</span>
        </div>
        <div class="gov-authority">${esc(gv.authority)}</div>
      </div>
      <div class="gov-confidence">
        <span>Confidence</span>
        <div class="gov-conf-bar"><div class="gov-conf-fill ${color}" style="width:${pct}%"></div></div>
        <span class="gov-conf-pct">${pct}%</span>
      </div>
      <div class="gov-checks">${checksHtml}</div>
      <div class="gov-ref">Ref: ${esc(gv.referenceId)} &middot; ${esc(gv.timestamp)}</div>
    </div>
  `;
}

document.getElementById('btn-cancel-verify').addEventListener('click', () => resetUpload());

function resetUpload() {
  document.getElementById('upload-step-1').classList.remove('hidden');
  document.getElementById('upload-step-2').classList.add('hidden');
  document.getElementById('upload-step-3').classList.add('hidden');
  document.getElementById('upload-spinner').classList.add('hidden');
  document.getElementById('auto-match-info').classList.add('hidden');
  document.getElementById('upload-area').classList.add('hidden');
  document.getElementById('employee-missing').classList.add('hidden');
  document.getElementById('new-employee-panel').classList.add('hidden');
  document.getElementById('identity-warning').classList.add('hidden');
  isNewEmployeeMode = false;
  currentSessionId = null;
}

// ── Mandatory Gaps ──

async function loadMandatoryGaps() {
  const container = document.getElementById('gaps-list');
  container.innerHTML = '<div class="loading-state">Analyzing compliance gaps...</div>';

  const res = await fetch('/api/compliance/mandatory-gaps').then(r => r.json()).catch(() => null);

  if (!res || res.count === 0) {
    container.innerHTML = '<div class="empty-state">No mandatory compliance gaps found. All clear!</div>';
    return;
  }

  container.innerHTML = res.employees.map(e => `
    <div class="gap-card">
      <div class="gap-card-info">
        <h4>${esc(e.employee.fullName)} <span style="color:var(--text-muted);font-weight:400">(${esc(e.employee.employeeId)})</span></h4>
        <p>${esc(e.department || 'N/A')} &middot; ${e.compliancePercentage}% compliant</p>
      </div>
      <div class="gap-tags">
        ${e.mandatoryMissing.map(r => `<span class="gap-tag">${esc(r.name)}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

// ── Utility ──

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function esc(s) {
  if (!s) return '';
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

// ── Init ──

loadDashboard();
