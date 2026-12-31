const state = {
  shelters: [],
  residents: [],
  supplies: [],
  incidents: [],
  residentQuery: ''
};

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast show ${isError ? 'err' : 'ok'}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.className = 'toast';
  }, 3500);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shelterNameById(id) {
  const found = state.shelters.find((s) => s.id === id);
  return found ? found.name : id;
}

function renderKpis(metrics) {
  document.getElementById('kpi-shelters').textContent = `${metrics.openShelters} / ${metrics.totalShelters}`;
  document.getElementById('kpi-occupancy').textContent = `${metrics.totalOccupied} / ${metrics.totalCapacity}`;
  document.getElementById('kpi-residents').textContent = String(metrics.activeResidents);
  document.getElementById('kpi-low-stock').textContent = String(metrics.lowStockSupplies);
  document.getElementById('kpi-incidents').textContent = String(metrics.openIncidents ?? 0);
}

function renderShelters() {
  const container = document.getElementById('shelter-list');
  if (!state.shelters.length) {
    container.innerHTML = '<p class="shelter-meta">No shelters registered yet.</p>';
    return;
  }

  container.innerHTML = state.shelters
    .map((s) => {
      const pct = s.capacity > 0 ? Math.min(100, Math.round((s.occupied / s.capacity) * 100)) : 0;
      const fillClass = pct >= 100 ? 'full' : pct >= 80 ? 'high' : '';
      const nextStatus = s.status === 'standby' ? 'open' : 'standby';
      const nextLabel = s.status === 'standby' ? 'Activate Shelter' : 'Set Standby';

      return `
        <article class="shelter-item">
          <div class="shelter-head">
            <h3>${escapeHtml(s.name)}</h3>
            <span class="badge badge-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>
          </div>
          <p class="shelter-meta">${escapeHtml(s.location)} &bull; Contact: ${escapeHtml(s.contact)}</p>
          <div class="progress-track">
            <div class="progress-fill ${fillClass}" style="width: ${pct}%"></div>
          </div>
          <div class="shelter-footer">
            <span><strong>${s.occupied}</strong> / ${s.capacity} beds occupied (${pct}%)</span>
            <div>
              ${s.medicalStation ? '<span class="badge badge-tag">Medical</span>' : ''}
              ${s.petFriendly ? '<span class="badge badge-tag">Pet Friendly</span>' : ''}
              <button class="btn-secondary" data-toggle-shelter="${escapeHtml(s.id)}" data-next-status="${nextStatus}">${nextLabel}</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const selectOptions = state.shelters
    .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${s.occupied}/${s.capacity})</option>`)
    .join('');
  document.getElementById('resident-shelter-select').innerHTML = selectOptions;
  document.getElementById('supply-shelter-select').innerHTML = selectOptions;
  document.getElementById('incident-shelter-select').innerHTML = selectOptions;
}

function renderResidents() {
  const tbody = document.getElementById('resident-tbody');
  const q = state.residentQuery.trim().toLowerCase();
  const active = state.residents.filter((r) => {
    if (r.checkedOutAt) return false;
    if (!q) return true;
    const shelter = shelterNameById(r.shelterId).toLowerCase();
    return (
      r.fullName.toLowerCase().includes(q) ||
      r.specialNeeds.toLowerCase().includes(q) ||
      shelter.includes(q)
    );
  });
  if (!active.length) {
    tbody.innerHTML = '<tr><td colspan="6">No matching active evacuees.</td></tr>';
    return;
  }

  tbody.innerHTML = active
    .map(
      (r) => `
      <tr>
        <td><strong>${escapeHtml(r.fullName)}</strong></td>
        <td>${escapeHtml(r.ageGroup)}</td>
        <td>${escapeHtml(shelterNameById(r.shelterId))}</td>
        <td>${escapeHtml(r.specialNeeds)}</td>
        <td>${escapeHtml(r.emergencyContact)}</td>
        <td><button class="btn-secondary" data-checkout="${escapeHtml(r.id)}">Check Out</button></td>
      </tr>
    `
    )
    .join('');
}

function renderSupplies() {
  const tbody = document.getElementById('supply-tbody');
  if (!state.supplies.length) {
    tbody.innerHTML = '<tr><td colspan="5">No supply records logged.</td></tr>';
    return;
  }

  tbody.innerHTML = state.supplies
    .map((item) => {
      const isLow = item.quantity <= item.minThreshold;
      return `
        <tr>
          <td><strong>${escapeHtml(item.item)}</strong></td>
          <td>${escapeHtml(item.category)}</td>
          <td>${escapeHtml(shelterNameById(item.shelterId))}</td>
          <td>${item.quantity} ${escapeHtml(item.unit)} (min ${item.minThreshold})</td>
          <td>
            <span class="badge ${isLow ? 'badge-full' : 'badge-open'}">
              ${isLow ? 'LOW STOCK' : 'ADEQUATE'}
            </span>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function refreshDashboard() {
  const data = await api('/api/dashboard');
  state.shelters = data.shelters;
  state.residents = data.residents;
  state.supplies = data.supplies;
  state.incidents = data.incidents || [];
  renderKpis(data.metrics);
  renderShelters();
  renderResidents();
  renderSupplies();
  renderIncidents();
}

function renderIncidents() {
  const tbody = document.getElementById('incident-tbody');
  if (!state.incidents.length) {
    tbody.innerHTML = '<tr><td colspan="6">No incidents reported.</td></tr>';
    return;
  }

  tbody.innerHTML = state.incidents
    .map((inc) => {
      const sevClass = inc.severity === 'critical' || inc.severity === 'high' ? 'badge-full' : 'badge-standby';
      const statusClass = inc.status === 'resolved' ? 'badge-open' : 'badge-standby';
      return `
        <tr>
          <td><span class="badge ${sevClass}">${escapeHtml(inc.severity)}</span></td>
          <td><strong>${escapeHtml(inc.title)}</strong></td>
          <td>${escapeHtml(shelterNameById(inc.shelterId))}</td>
          <td>${escapeHtml(inc.notes || '-')}</td>
          <td><span class="badge ${statusClass}">${escapeHtml(inc.status)}</span></td>
          <td>
            ${
              inc.status === 'open'
                ? `<button class="btn-secondary" data-resolve-incident="${escapeHtml(inc.id)}">Resolve</button>`
                : 'Closed'
            }
          </td>
        </tr>
      `;
    })
    .join('');
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

document.getElementById('shelter-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/shelters', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        location: fd.get('location'),
        capacity: Number(fd.get('capacity')),
        contact: fd.get('contact'),
        medicalStation: fd.get('medicalStation') === 'on',
        petFriendly: fd.get('petFriendly') === 'on'
      })
    });
    e.target.reset();
    await refreshDashboard();
    showToast('Shelter registered.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('resident-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/residents', {
      method: 'POST',
      body: JSON.stringify({
        fullName: fd.get('fullName'),
        ageGroup: fd.get('ageGroup'),
        shelterId: fd.get('shelterId'),
        specialNeeds: fd.get('specialNeeds'),
        emergencyContact: fd.get('emergencyContact')
      })
    });
    e.target.reset();
    await refreshDashboard();
    showToast('Resident checked in.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('supply-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/supplies', {
      method: 'POST',
      body: JSON.stringify({
        shelterId: fd.get('shelterId'),
        item: fd.get('item'),
        category: fd.get('category'),
        unit: fd.get('unit'),
        quantity: Number(fd.get('quantity')),
        minThreshold: Number(fd.get('minThreshold'))
      })
    });
    e.target.reset();
    await refreshDashboard();
    showToast('Supply inventory updated.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.addEventListener('click', async (e) => {
  const toggleBtn = e.target.closest('[data-toggle-shelter]');
  if (toggleBtn) {
    try {
      await api(`/api/shelters/${toggleBtn.dataset.toggleShelter}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: toggleBtn.dataset.nextStatus })
      });
      await refreshDashboard();
      showToast('Shelter status updated.');
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }

  const checkoutBtn = e.target.closest('[data-checkout]');
  if (checkoutBtn) {
    try {
      await api(`/api/residents/${checkoutBtn.dataset.checkout}/checkout`, {
        method: 'POST'
      });
      await refreshDashboard();
      showToast('Resident checked out.');
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }

  const resolveBtn = e.target.closest('[data-resolve-incident]');
  if (resolveBtn) {
    try {
      await api(`/api/incidents/${resolveBtn.dataset.resolveIncident}/resolve`, {
        method: 'POST'
      });
      await refreshDashboard();
      showToast('Incident marked resolved.');
    } catch (err) {
      showToast(err.message, true);
    }
  }
});

document.getElementById('resident-search').addEventListener('input', (e) => {
  state.residentQuery = e.target.value;
  renderResidents();
});

document.getElementById('incident-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/incidents', {
      method: 'POST',
      body: JSON.stringify({
        shelterId: fd.get('shelterId'),
        severity: fd.get('severity'),
        title: fd.get('title'),
        notes: fd.get('notes')
      })
    });
    e.target.reset();
    await refreshDashboard();
    showToast('Incident logged.');
  } catch (err) {
    showToast(err.message, true);
  }
});

refreshDashboard().catch((err) => showToast(err.message, true));
