const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_FILE = path.join(__dirname, '..', 'data', 'shelterlog.json');

function createSeedData() {
  const now = new Date().toISOString();
  return {
    shelters: [
      {
        id: 'sh-central',
        name: 'Central Community Hall',
        location: '120 Civic Center Blvd',
        capacity: 150,
        occupied: 2,
        status: 'open',
        contact: '555-0101',
        medicalStation: true,
        petFriendly: true,
        updatedAt: now
      },
      {
        id: 'sh-northside',
        name: 'Northside High Gymnasium',
        location: '480 Oakridge Ave',
        capacity: 220,
        occupied: 1,
        status: 'open',
        contact: '555-0144',
        medicalStation: true,
        petFriendly: false,
        updatedAt: now
      },
      {
        id: 'sh-harbor',
        name: 'Harbor Relief Annex',
        location: '18 Pierfront Rd',
        capacity: 80,
        occupied: 0,
        status: 'standby',
        contact: '555-0199',
        medicalStation: false,
        petFriendly: true,
        updatedAt: now
      }
    ],
    residents: [
      {
        id: 'res-1001',
        fullName: 'Maya Lin',
        ageGroup: 'adult',
        shelterId: 'sh-central',
        specialNeeds: 'Asthma inhaler',
        emergencyContact: '555-0211',
        checkedInAt: now,
        checkedOutAt: null
      },
      {
        id: 'res-1002',
        fullName: 'Arthur Pendelton',
        ageGroup: 'senior',
        shelterId: 'sh-central',
        specialNeeds: 'Wheelchair access',
        emergencyContact: '555-0245',
        checkedInAt: now,
        checkedOutAt: null
      },
      {
        id: 'res-1003',
        fullName: 'Elena Rostova',
        ageGroup: 'adult',
        shelterId: 'sh-northside',
        specialNeeds: 'None',
        emergencyContact: '555-0288',
        checkedInAt: now,
        checkedOutAt: null
      }
    ],
    supplies: [
      {
        id: 'sup-2001',
        shelterId: 'sh-central',
        item: 'Bottled Water (1L)',
        category: 'water',
        quantity: 320,
        unit: 'bottles',
        minThreshold: 150,
        updatedAt: now
      },
      {
        id: 'sup-2002',
        shelterId: 'sh-central',
        item: 'First Aid Trauma Kits',
        category: 'medical',
        quantity: 8,
        unit: 'kits',
        minThreshold: 12,
        updatedAt: now
      },
      {
        id: 'sup-2003',
        shelterId: 'sh-northside',
        item: 'Thermal Blankets',
        category: 'bedding',
        quantity: 140,
        unit: 'units',
        minThreshold: 50,
        updatedAt: now
      }
    ],
    incidents: [
      {
        id: 'inc-3001',
        shelterId: 'sh-central',
        severity: 'high',
        title: 'Backup generator fuel check',
        notes: 'Reserve tank at 45%; scheduled refuel requested.',
        status: 'open',
        reportedAt: now,
        resolvedAt: null
      }
    ]
  };
}

function ensureDataFile(dataFile = DEFAULT_DATA_FILE) {
  const dir = path.dirname(dataFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(createSeedData(), null, 2), 'utf8');
  }
}

function readData(dataFile = DEFAULT_DATA_FILE) {
  ensureDataFile(dataFile);
  const raw = fs.readFileSync(dataFile, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.incidents)) {
    parsed.incidents = [];
  }
  return parsed;
}

function writeData(data, dataFile = DEFAULT_DATA_FILE) {
  ensureDataFile(dataFile);
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
}

function recalculateOccupancy(data) {
  const counts = {};
  for (const r of data.residents) {
    if (!r.checkedOutAt) {
      counts[r.shelterId] = (counts[r.shelterId] || 0) + 1;
    }
  }
  for (const s of data.shelters) {
    s.occupied = counts[s.id] || 0;
    if (s.status !== 'standby') {
      s.status = s.occupied >= s.capacity ? 'full' : 'open';
    }
  }
}

function generateId(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex')}`;
}

function getDashboardSummary(dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  recalculateOccupancy(data);
  const totalCapacity = data.shelters.reduce((sum, s) => sum + s.capacity, 0);
  const totalOccupied = data.shelters.reduce((sum, s) => sum + s.occupied, 0);
  const openShelters = data.shelters.filter((s) => s.status === 'open').length;
  const activeResidents = data.residents.filter((r) => !r.checkedOutAt).length;
  const lowStockSupplies = data.supplies.filter((item) => item.quantity <= item.minThreshold).length;
  const openIncidents = data.incidents.filter((inc) => inc.status === 'open').length;

  return {
    metrics: {
      totalShelters: data.shelters.length,
      openShelters,
      totalCapacity,
      totalOccupied,
      activeResidents,
      lowStockSupplies,
      openIncidents
    },
    shelters: data.shelters,
    residents: data.residents,
    supplies: data.supplies,
    incidents: data.incidents
  };
}

function createShelter(payload, dataFile = DEFAULT_DATA_FILE) {
  const name = String(payload.name || '').trim();
  const location = String(payload.location || '').trim();
  const capacity = Number(payload.capacity);
  if (!name || !location || !Number.isFinite(capacity) || capacity <= 0) {
    const err = new Error('Shelter name, location, and positive capacity are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  const now = new Date().toISOString();
  const shelter = {
    id: generateId('sh'),
    name,
    location,
    capacity: Math.floor(capacity),
    occupied: 0,
    status: payload.status === 'standby' ? 'standby' : 'open',
    contact: String(payload.contact || 'N/A').trim(),
    medicalStation: Boolean(payload.medicalStation),
    petFriendly: Boolean(payload.petFriendly),
    updatedAt: now
  };
  data.shelters.push(shelter);
  writeData(data, dataFile);
  return shelter;
}

function updateShelter(id, payload, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const shelter = data.shelters.find((s) => s.id === id);
  if (!shelter) {
    const err = new Error('Shelter not found.');
    err.statusCode = 404;
    throw err;
  }
  if (payload.status && ['open', 'full', 'standby'].includes(payload.status)) {
    shelter.status = payload.status;
  }
  if (payload.capacity !== undefined) {
    const cap = Number(payload.capacity);
    if (!Number.isFinite(cap) || cap <= 0) {
      const err = new Error('Capacity must be a positive number.');
      err.statusCode = 400;
      throw err;
    }
    shelter.capacity = Math.floor(cap);
  }
  shelter.updatedAt = new Date().toISOString();
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return shelter;
}

function checkInResident(payload, dataFile = DEFAULT_DATA_FILE) {
  const fullName = String(payload.fullName || '').trim();
  const shelterId = String(payload.shelterId || '').trim();
  const ageGroup = ['adult', 'child', 'senior'].includes(payload.ageGroup)
    ? payload.ageGroup
    : 'adult';

  if (!fullName || !shelterId) {
    const err = new Error('Resident fullName and shelterId are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  recalculateOccupancy(data);
  const shelter = data.shelters.find((s) => s.id === shelterId);
  if (!shelter) {
    const err = new Error('Target shelter not found.');
    err.statusCode = 404;
    throw err;
  }
  if (shelter.status === 'standby') {
    const err = new Error('Cannot check in to a shelter on standby.');
    err.statusCode = 409;
    throw err;
  }
  if (shelter.occupied >= shelter.capacity) {
    const err = new Error('Target shelter is at full capacity.');
    err.statusCode = 409;
    throw err;
  }

  const resident = {
    id: generateId('res'),
    fullName,
    ageGroup,
    shelterId,
    specialNeeds: String(payload.specialNeeds || 'None').trim() || 'None',
    emergencyContact: String(payload.emergencyContact || 'N/A').trim() || 'N/A',
    checkedInAt: new Date().toISOString(),
    checkedOutAt: null
  };
  data.residents.unshift(resident);
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return resident;
}

function checkOutResident(id, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const resident = data.residents.find((r) => r.id === id);
  if (!resident) {
    const err = new Error('Resident not found.');
    err.statusCode = 404;
    throw err;
  }
  if (resident.checkedOutAt) {
    return resident;
  }
  resident.checkedOutAt = new Date().toISOString();
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return resident;
}

function upsertSupply(payload, dataFile = DEFAULT_DATA_FILE) {
  const shelterId = String(payload.shelterId || '').trim();
  const item = String(payload.item || '').trim();
  const quantity = Number(payload.quantity);
  const minThreshold = Number(payload.minThreshold ?? 10);

  if (!shelterId || !item || !Number.isFinite(quantity) || quantity < 0) {
    const err = new Error('shelterId, item, and non-negative quantity are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  const shelterExists = data.shelters.some((s) => s.id === shelterId);
  if (!shelterExists) {
    const err = new Error('Target shelter not found.');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date().toISOString();
  const existing = data.supplies.find(
    (s) => s.shelterId === shelterId && s.item.toLowerCase() === item.toLowerCase()
  );

  if (existing) {
    existing.quantity = Math.floor(quantity);
    if (Number.isFinite(minThreshold) && minThreshold >= 0) {
      existing.minThreshold = Math.floor(minThreshold);
    }
    if (payload.unit) existing.unit = String(payload.unit).trim();
    if (payload.category) existing.category = String(payload.category).trim();
    existing.updatedAt = now;
    writeData(data, dataFile);
    return existing;
  }

  const supply = {
    id: generateId('sup'),
    shelterId,
    item,
    category: String(payload.category || 'food').trim(),
    quantity: Math.floor(quantity),
    unit: String(payload.unit || 'units').trim(),
    minThreshold: Number.isFinite(minThreshold) && minThreshold >= 0 ? Math.floor(minThreshold) : 10,
    updatedAt: now
  };
  data.supplies.unshift(supply);
  writeData(data, dataFile);
  return supply;
}

function logIncident(payload, dataFile = DEFAULT_DATA_FILE) {
  const shelterId = String(payload.shelterId || '').trim();
  const title = String(payload.title || '').trim();
  const severity = ['low', 'medium', 'high', 'critical'].includes(payload.severity)
    ? payload.severity
    : 'medium';

  if (!shelterId || !title) {
    const err = new Error('shelterId and incident title are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  if (!data.shelters.some((s) => s.id === shelterId)) {
    const err = new Error('Target shelter not found.');
    err.statusCode = 404;
    throw err;
  }

  const incident = {
    id: generateId('inc'),
    shelterId,
    severity,
    title,
    notes: String(payload.notes || '').trim(),
    status: 'open',
    reportedAt: new Date().toISOString(),
    resolvedAt: null
  };
  data.incidents.unshift(incident);
  writeData(data, dataFile);
  return incident;
}

function resolveIncident(id, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const incident = data.incidents.find((i) => i.id === id);
  if (!incident) {
    const err = new Error('Incident not found.');
    err.statusCode = 404;
    throw err;
  }
  incident.status = 'resolved';
  incident.resolvedAt = new Date().toISOString();
  writeData(data, dataFile);
  return incident;
}

function exportResidentsCsv(dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const shelterMap = Object.fromEntries(data.shelters.map((s) => [s.id, s.name]));
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const header = ['ID', 'Full Name', 'Age Group', 'Shelter', 'Special Needs', 'Emergency Contact', 'Checked In At', 'Checked Out At'];
  const rows = data.residents.map((r) =>
    [
      r.id,
      r.fullName,
      r.ageGroup,
      shelterMap[r.shelterId] || r.shelterId,
      r.specialNeeds,
      r.emergencyContact,
      r.checkedInAt,
      r.checkedOutAt || 'ACTIVE'
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

module.exports = {
  DEFAULT_DATA_FILE,
  getDashboardSummary,
  createShelter,
  updateShelter,
  checkInResident,
  checkOutResident,
  upsertSupply,
  logIncident,
  resolveIncident,
  exportResidentsCsv
};
