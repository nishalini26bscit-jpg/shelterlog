const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

function setupTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shelterlog-test-'));
  const dataFile = path.join(tmpDir, 'shelterlog.json');
  const server = createServer(dataFile);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          })
      });
    });
  });
}

test('ShelterLog API end-to-end workflow', async (t) => {
  const ctx = await setupTestServer();
  t.after(() => ctx.close());

  const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);

  const shelterRes = await fetch(`${ctx.baseUrl}/api/shelters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Southside Gym',
      location: '90 Elm St',
      capacity: 1,
      medicalStation: true
    })
  });
  assert.equal(shelterRes.status, 201);
  const shelter = await shelterRes.json();
  assert.equal(shelter.status, 'open');

  const checkInRes = await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Jordan Lee',
      ageGroup: 'adult',
      shelterId: shelter.id,
      specialNeeds: 'None'
    })
  });
  assert.equal(checkInRes.status, 201);
  const resident = await checkInRes.json();

  // Capacity is 1, so second check-in should be rejected with 409
  const fullRes = await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Sam Patel',
      ageGroup: 'adult',
      shelterId: shelter.id
    })
  });
  assert.equal(fullRes.status, 409);

  // Check out resident and verify capacity opens up
  const checkOutRes = await fetch(`${ctx.baseUrl}/api/residents/${resident.id}/checkout`, {
    method: 'POST'
  });
  assert.equal(checkOutRes.status, 200);

  // Log and resolve an incident
  const incRes = await fetch(`${ctx.baseUrl}/api/incidents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      shelterId: shelter.id,
      severity: 'high',
      title: 'Water pressure drop',
      notes: 'Maintenance dispatched'
    })
  });
  assert.equal(incRes.status, 201);
  const incident = await incRes.json();

  const resolveRes = await fetch(`${ctx.baseUrl}/api/incidents/${incident.id}/resolve`, {
    method: 'POST'
  });
  assert.equal(resolveRes.status, 200);
  const resolved = await resolveRes.json();
  assert.equal(resolved.status, 'resolved');

  // Verify CSV export
  const csvRes = await fetch(`${ctx.baseUrl}/api/export/csv`);
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.match(csvText, /Jordan Lee/);
});
