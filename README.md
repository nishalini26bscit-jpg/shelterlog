# ShelterLog

Emergency shelter capacity, resident intake, and supply inventory logging application.

## Features
- **Shelter Capacity Tracking**: Monitor open, full, and standby shelters with real-time occupancy bars and medical/pet-friendly indicators.
- **Resident Intake & Check-Out**: Register evacuees into open shelters, record special needs and emergency contacts, and check out residents to free capacity.
- **Emergency Supply Inventory**: Track water, food, medical, bedding, and power supplies per shelter with automatic low-stock alerts.
- **Incident & Dispatch Logging**: Report, track, and resolve shelter incidents with severity levels.
- **Search & CSV Export**: Filter active evacuees and export resident rosters to CSV (`/api/export/csv`).
- **Zero-Dependency Node.js Server**: Built using Node's standard `http`, `fs`, and `crypto` modules with JSON persistence (`data/shelterlog.json`).

## Getting Started

```bash
npm start
```

Run tests:

```bash
npm test
```

Open `http://localhost:3080` in your browser.
