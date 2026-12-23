import React, { useEffect, useState } from 'react';

export function BusFormModal({ open, initialBus = null, schoolCenter, onClose, onSave, saving }) {
  const [busCode, setBusCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [regNo, setRegNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [attendantName, setAttendantName] = useState('');
  const [capacity, setCapacity] = useState('36');
  const [status, setStatus] = useState('parked');
  const [startStopName, setStartStopName] = useState('');
  const [midStopName, setMidStopName] = useState('');
  const [startTime, setStartTime] = useState('07:40 AM');

  useEffect(() => {
    if (!open) return;
    if (initialBus) {
      setBusCode(initialBus.busCode || '');
      setRouteName(initialBus.routeName || '');
      setRegNo(initialBus.regNo || '');
      setDriverName(initialBus.driverName || '');
      setDriverPhone(initialBus.driverPhone || '');
      setAttendantName(initialBus.attendantName || '');
      setCapacity(String(initialBus.capacity || 36));
      setStatus(initialBus.status || 'parked');
      setStartStopName(initialBus.stops?.[0]?.name || '');
      setMidStopName(initialBus.stops?.[1]?.name || '');
      setStartTime(initialBus.stops?.[0]?.scheduledTime || '07:40 AM');
    } else {
      setBusCode('');
      setRouteName('');
      setRegNo('');
      setDriverName('');
      setDriverPhone('');
      setAttendantName('');
      setCapacity('36');
      setStatus('parked');
      setStartStopName('');
      setMidStopName('');
      setStartTime('07:40 AM');
    }
  }, [open, initialBus]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const centerLat = Number(schoolCenter?.lat) || 34.0695;
    const centerLng = Number(schoolCenter?.lng) || 74.8206;

    const payload = {
      busCode: busCode.trim().toUpperCase(),
      routeName: routeName.trim(),
      regNo: regNo.trim().toUpperCase(),
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      attendantName: attendantName.trim() || 'Route Attendant',
      capacity: Number(capacity) || 36,
      status,
    };

    if (!initialBus) {
      const stops = [
        {
          id: `st-${Date.now()}-1`,
          name: startStopName.trim() || `${payload.routeName} Start`,
          scheduledTime: startTime.trim() || '07:40 AM',
          lat: Number((centerLat - 0.018).toFixed(6)),
          lng: Number((centerLng - 0.018).toFixed(6)),
        },
      ];
      if (midStopName.trim()) {
        stops.push({
          id: `st-${Date.now()}-2`,
          name: midStopName.trim(),
          scheduledTime: '07:58 AM',
          lat: Number((centerLat - 0.008).toFixed(6)),
          lng: Number((centerLng - 0.009).toFixed(6)),
        });
      }
      stops.push({
        id: `st-${Date.now()}-3`,
        name: 'Campus Main Gate',
        scheduledTime: '08:15 AM',
        lat: centerLat,
        lng: centerLng,
      });
      payload.stops = stops;
    }

    onSave(payload);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialBus ? 'Edit bus route' : 'Add bus route'}
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
    >
      <div className="w-full max-w-[540px] rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            {initialBus ? `Edit ${initialBus.busCode}` : 'Add bus & route'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Bus code</span>
            <input
              type="text"
              required
              value={busCode}
              onChange={(e) => setBusCode(e.target.value)}
              placeholder="BUS-08"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Route name</span>
            <input
              type="text"
              required
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="#08 Nowgam Bypass"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Registration #</span>
            <input
              type="text"
              value={regNo}
              onChange={(e) => setRegNo(e.target.value)}
              placeholder="JK-01-Z-4408"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Capacity</span>
            <input
              type="number"
              min="8"
              max="80"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Driver name</span>
            <input
              type="text"
              required
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="Mr. Rashid Ahmad"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Driver phone</span>
            <input
              type="tel"
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              placeholder="+91 94190 00000"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Attendant</span>
            <input
              type="text"
              value={attendantName}
              onChange={(e) => setAttendantName(e.target.value)}
              placeholder="Route Attendant"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-body text-label-md text-light-on-surface-variant">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
            >
              <option value="on_route">On route</option>
              <option value="delayed">Delayed</option>
              <option value="parked">Parked</option>
              <option value="completed">Arrived / Completed</option>
            </select>
          </label>

          {!initialBus && (
            <>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">First stop</span>
                <input
                  type="text"
                  value={startStopName}
                  onChange={(e) => setStartStopName(e.target.value)}
                  placeholder="e.g. Nowgam Crossing"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">First pickup time</span>
                <input
                  type="text"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  placeholder="07:40 AM"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-mono text-body-md"
                />
              </label>

              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">Intermediate stop (optional)</span>
                <input
                  type="text"
                  value={midStopName}
                  onChange={(e) => setMidStopName(e.target.value)}
                  placeholder="e.g. Natipora Chowk"
                  className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-gutter-sm py-gutter-xs font-body text-body-md"
                />
              </label>
            </>
          )}

          <div className="sm:col-span-2 flex items-center justify-end gap-gutter-sm pt-gutter-sm">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container dark:bg-dark-surface-container-high font-body text-label-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-gutter-lg py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-body text-label-md cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving…' : initialBus ? 'Save changes' : 'Add bus'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
