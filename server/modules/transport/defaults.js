function makeStop(id, name, scheduledTime, lat, lng) {
  return { id, name, scheduledTime, lat, lng };
}

function makeBus(overrides) {
  const stops = overrides.stops || [];
  const startStop = stops[0] || { lat: 34.0837, lng: 74.7973, name: 'Campus Gate' };
  const activeIdx = Math.min(overrides.activeStopIndex ?? 1, Math.max(stops.length - 1, 0));
  const current = stops[activeIdx] || startStop;
  const next = stops[Math.min(activeIdx + 1, Math.max(stops.length - 1, 0))] || startStop;
  return {
    id: overrides.id,
    busCode: overrides.busCode,
    routeName: overrides.routeName,
    regNo: overrides.regNo,
    driverName: overrides.driverName,
    driverPhone: overrides.driverPhone,
    attendantName: overrides.attendantName || 'School Attendant',
    capacity: overrides.capacity || 36,
    status: overrides.status || 'on_route',
    delayMinutes: overrides.delayMinutes || 0,
    speedKmh: overrides.speedKmh ?? 28,
    heading: overrides.heading ?? 90,
    activeStopIndex: activeIdx,
    currentLat: overrides.currentLat ?? current.lat,
    currentLng: overrides.currentLng ?? current.lng,
    nextStop: overrides.nextStop || next.name,
    etaMinutes: overrides.etaMinutes ?? 8,
    lastUpdatedIso: new Date().toISOString(),
    source: overrides.source || 'telemetry',
    stops,
  };
}

export const SCHOOL_CENTERS = {
  'chinar-valley-rajbagh': { lat: 34.0695, lng: 74.8206, label: 'Rajbagh, Srinagar' },
  'dal-view-nishat': { lat: 34.1225, lng: 74.8781, label: 'Nishat, Srinagar' },
  'jhelum-prep-baramulla': { lat: 34.209, lng: 74.3429, label: 'Baramulla' },
};

export function getDefaultSchoolCenter(schoolId) {
  return SCHOOL_CENTERS[schoolId] || { lat: 34.0837, lng: 74.7973, label: 'Srinagar, J&K' };
}

export function createStarterTransport(schoolId) {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);

  if (schoolId === 'chinar-valley-rajbagh') {
    return {
      schoolId,
      schoolCenter: getDefaultSchoolCenter(schoolId),
      buses: [
        makeBus({
          id: 'bus-04',
          busCode: 'BUS-04',
          routeName: '#04 Lal Chowk',
          regNo: 'JK-01-Z-4404',
          driverName: 'Ghulam Nabi Dar',
          driverPhone: '+91 94190 22104',
          attendantName: 'Shabnam Bano',
          capacity: 38,
          status: 'on_route',
          delayMinutes: 0,
          speedKmh: 26,
          activeStopIndex: 1,
          etaMinutes: 7,
          stops: [
            makeStop('st-04-1', 'Lal Chowk Clock Tower', '07:45 AM', 34.0725, 74.8087),
            makeStop('st-04-2', 'Residency Road Crossing', '07:55 AM', 34.0748, 74.8152),
            makeStop('st-04-3', 'Jawahar Nagar Chowk', '08:04 AM', 34.0652, 74.8124),
            makeStop('st-04-4', 'Rajbagh Campus Gate 1', '08:15 AM', 34.0695, 74.8206),
          ],
        }),
        makeBus({
          id: 'bus-06',
          busCode: 'BUS-06',
          routeName: '#06 Karan Nagar',
          regNo: 'JK-01-Z-4406',
          driverName: 'Tariq Ahmad Lone',
          driverPhone: '+91 94190 22106',
          attendantName: 'Rubeena Akhter',
          capacity: 36,
          status: 'delayed',
          delayMinutes: 9,
          speedKmh: 14,
          activeStopIndex: 1,
          etaMinutes: 14,
          stops: [
            makeStop('st-06-1', 'Karan Nagar Square', '07:35 AM', 34.0846, 74.7988),
            makeStop('st-06-2', 'SMHS Hospital Road', '07:46 AM', 34.0823, 74.8049),
            makeStop('st-06-3', 'Batamaloo Bypass', '07:58 AM', 34.0741, 74.8022),
            makeStop('st-06-4', 'Rajbagh Campus Gate 1', '08:15 AM', 34.0695, 74.8206),
          ],
        }),
        makeBus({
          id: 'bus-09',
          busCode: 'BUS-09',
          routeName: '#09 Hazratbal',
          regNo: 'JK-01-Z-4409',
          driverName: 'Bilal Ahmad Sofi',
          driverPhone: '+91 94190 22109',
          attendantName: 'Firdousa Jan',
          capacity: 40,
          status: 'on_route',
          delayMinutes: 0,
          speedKmh: 31,
          activeStopIndex: 1,
          etaMinutes: 11,
          stops: [
            makeStop('st-09-1', 'Hazratbal Shrine Stand', '07:25 AM', 34.1297, 74.8414),
            makeStop('st-09-2', 'Rainawari Junction', '07:42 AM', 34.1021, 74.8256),
            makeStop('st-09-3', 'Dalgate Bridge', '07:58 AM', 34.0772, 74.8321),
            makeStop('st-09-4', 'Rajbagh Campus Gate 1', '08:15 AM', 34.0695, 74.8206),
          ],
        }),
        makeBus({
          id: 'bus-02',
          busCode: 'BUS-02',
          routeName: '#02 Hyderpora',
          regNo: 'JK-01-Z-4402',
          driverName: 'Manzoor Ahmad Mir',
          driverPhone: '+91 94190 22102',
          attendantName: 'Amina Begum',
          capacity: 32,
          status: 'parked',
          delayMinutes: 0,
          speedKmh: 0,
          activeStopIndex: 3,
          etaMinutes: 0,
          stops: [
            makeStop('st-02-1', 'Hyderpora Flyover', '07:30 AM', 34.0345, 74.7916),
            makeStop('st-02-2', 'Sanat Nagar Chowk', '07:45 AM', 34.0419, 74.8012),
            makeStop('st-02-3', 'Rambagh Crossing', '07:59 AM', 34.0581, 74.8091),
            makeStop('st-02-4', 'Rajbagh Campus Gate 1', '08:15 AM', 34.0695, 74.8206),
          ],
        }),
      ],
      boardingLogs: [
        {
          id: 'brd-01',
          date: today,
          busId: 'bus-04',
          busRoute: '#04 Lal Chowk',
          studentId: 's-1',
          studentName: 'Ayaan Mir',
          stopName: 'Residency Road Crossing',
          status: 'boarded',
          timestampIso: nowIso,
          loggedBy: 'Shabnam Bano',
        },
        {
          id: 'brd-02',
          date: today,
          busId: 'bus-06',
          busRoute: '#06 Karan Nagar',
          studentId: 's-3',
          studentName: 'Rehan Rather',
          stopName: 'Karan Nagar Square',
          status: 'boarded',
          timestampIso: nowIso,
          loggedBy: 'Rubeena Akhter',
        },
      ],
      alerts: [
        {
          id: 'alt-01',
          busId: 'bus-06',
          busCode: 'BUS-06',
          routeName: '#06 Karan Nagar',
          severity: 'warning',
          message: 'Minor traffic congestion near SMHS Hospital Road (+9 min ETA).',
          resolved: false,
          createdAtIso: nowIso,
          createdBy: 'Transport Desk',
        },
      ],
      updatedAtIso: nowIso,
    };
  }

  if (schoolId === 'dal-view-nishat') {
    return {
      schoolId,
      schoolCenter: getDefaultSchoolCenter(schoolId),
      buses: [
        makeBus({
          id: 'bus-dv-01',
          busCode: 'BUS-01',
          routeName: '#01 Boulevard',
          regNo: 'JK-01-D-1101',
          driverName: 'Farooq Ahmad Bhat',
          driverPhone: '+91 94190 33101',
          attendantName: 'Nasreena Jan',
          capacity: 36,
          status: 'on_route',
          delayMinutes: 0,
          speedKmh: 29,
          activeStopIndex: 1,
          etaMinutes: 8,
          stops: [
            makeStop('st-dv-1', 'Dalgate Point', '07:40 AM', 34.0772, 74.8321),
            makeStop('st-dv-2', 'Nehru Park Boulevard', '07:52 AM', 34.0888, 74.8469),
            makeStop('st-dv-3', 'Nishat Campus Gate', '08:10 AM', 34.1225, 74.8781),
          ],
        }),
        makeBus({
          id: 'bus-dv-02',
          busCode: 'BUS-02',
          routeName: '#02 Shalimar',
          regNo: 'JK-01-D-1102',
          driverName: 'Javed Iqbal Wani',
          driverPhone: '+91 94190 33102',
          attendantName: 'Sakeena Begum',
          capacity: 34,
          status: 'parked',
          delayMinutes: 0,
          speedKmh: 0,
          activeStopIndex: 2,
          etaMinutes: 0,
          stops: [
            makeStop('st-dv-4', 'Shalimar Garden Gate', '07:48 AM', 34.1496, 74.8732),
            makeStop('st-dv-5', 'Brein Chowk', '07:58 AM', 34.1328, 74.8749),
            makeStop('st-dv-6', 'Nishat Campus Gate', '08:10 AM', 34.1225, 74.8781),
          ],
        }),
      ],
      boardingLogs: [],
      alerts: [],
      updatedAtIso: nowIso,
    };
  }

  if (schoolId === 'jhelum-prep-baramulla') {
    return {
      schoolId,
      schoolCenter: getDefaultSchoolCenter(schoolId),
      buses: [
        makeBus({
          id: 'bus-jp-03',
          busCode: 'BUS-03',
          routeName: '#03 Sopore Rd',
          regNo: 'JK-05-B-2203',
          driverName: 'Abdul Majeed Ganai',
          driverPhone: '+91 94190 44103',
          attendantName: 'Shamima Bano',
          capacity: 32,
          status: 'on_route',
          delayMinutes: 0,
          speedKmh: 34,
          activeStopIndex: 1,
          etaMinutes: 9,
          stops: [
            makeStop('st-jp-1', 'Sopore Bypass Chowk', '07:35 AM', 34.2345, 74.3821),
            makeStop('st-jp-2', 'Sangrama Highway Stop', '07:50 AM', 34.222, 74.3652),
            makeStop('st-jp-3', 'Baramulla Campus Gate', '08:10 AM', 34.209, 74.3429),
          ],
        }),
      ],
      boardingLogs: [],
      alerts: [],
      updatedAtIso: nowIso,
    };
  }

  const center = getDefaultSchoolCenter(schoolId);
  return {
    schoolId,
    schoolCenter: center,
    buses: [
      makeBus({
        id: 'bus-01',
        busCode: 'BUS-01',
        routeName: '#01 Main Corridor',
        regNo: 'JK-01-S-1001',
        driverName: 'Senior Fleet Driver',
        driverPhone: '+91 94190 00001',
        attendantName: 'Route Attendant',
        capacity: 36,
        status: 'parked',
        delayMinutes: 0,
        speedKmh: 0,
        activeStopIndex: 0,
        etaMinutes: 0,
        stops: [
          makeStop('st-gen-1', 'City Center Pickup', '07:45 AM', center.lat - 0.014, center.lng - 0.016),
          makeStop('st-gen-2', 'Main Highway Crossing', '08:00 AM', center.lat - 0.006, center.lng - 0.008),
          makeStop('st-gen-3', 'Campus Main Gate', '08:15 AM', center.lat, center.lng),
        ],
      }),
    ],
    boardingLogs: [],
    alerts: [],
    updatedAtIso: nowIso,
  };
}
