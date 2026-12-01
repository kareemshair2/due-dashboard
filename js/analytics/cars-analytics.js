import { sum } from "../utils/number-utils.js";

function safeEfficiency(distance, fuel) {
  return Number.isFinite(distance) && Number.isFinite(fuel) && fuel > 0 ? distance / fuel : null;
}

export function summarizeCars(rows) {
  const trips = rows.filter((row) => row.isTrip);
  const invalid = rows.filter((row) => !row.isOdometerValid);
  const totalDistance = sum(trips.map((row) => row.distance));
  const totalFuel = sum(
    trips.map((row) => row.fuel).filter((value) => Number.isFinite(value) && value > 0),
  );
  const totalCost = sum(
    rows.map((row) => row.cost).filter((value) => Number.isFinite(value)),
  );
  // متوسط سعر اللتر: تُجمع التكلفة واللترات من نفس السجلات فقط،
  // حتى لا تدخل تكلفة سجل بلا لترات في القسمة.
  const fuelRows = rows.filter(
    (row) => Number.isFinite(row.fuel) && row.fuel > 0 && Number.isFinite(row.cost),
  );
  const fuelCost = sum(fuelRows.map((row) => row.cost));
  const fuelLiters = sum(fuelRows.map((row) => row.fuel));
  const costPerLiter = fuelLiters > 0 ? fuelCost / fuelLiters : null;
  const totalKmRaw = sum(
    rows.map((row) => row.kmRaw).filter((value) => Number.isFinite(value)),
  );

  const vehicleMap = new Map();
  for (const row of rows) {
    const key = row.vehicle || "غير محدد";
    if (!vehicleMap.has(key)) {
      vehicleMap.set(key, {
        vehicle: key,
        records: 0,
        trips: 0,
        distance: 0,
        fuel: 0,
        cost: 0,
        invalid: 0,
        drivers: new Set(),
      });
    }
    const item = vehicleMap.get(key);
    item.records += 1;
    if (row.driver) item.drivers.add(row.driver);
    if (row.isTrip) {
      item.trips += 1;
      item.distance += row.distance;
    } else {
      item.invalid += 1;
    }
    if (row.isTrip && Number.isFinite(row.fuel) && row.fuel > 0) item.fuel += row.fuel;
    if (Number.isFinite(row.cost)) item.cost += row.cost;
  }

  const byVehicle = [...vehicleMap.values()]
    .map((item) => ({
      ...item,
      driverCount: item.drivers.size,
      drivers: [...item.drivers],
      efficiency: safeEfficiency(item.distance, item.fuel),
      costPerKm: item.distance > 0 ? item.cost / item.distance : null,
    }))
    .sort((a, b) => b.distance - a.distance || a.vehicle.localeCompare(b.vehicle, "ar"));

  const dayMap = new Map();
  for (const row of rows) {
    const key = row.date || "غير محدد";
    if (!dayMap.has(key)) {
      dayMap.set(key, { date: key, records: 0, trips: 0, distance: 0, fuel: 0, cost: 0 });
    }
    const day = dayMap.get(key);
    day.records += 1;
    if (row.isTrip) {
      day.trips += 1;
      day.distance += row.distance;
    }
    if (row.isTrip && Number.isFinite(row.fuel) && row.fuel > 0) day.fuel += row.fuel;
    if (Number.isFinite(row.cost)) day.cost += row.cost;
  }

  const byDay = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

  // ---- سائقون: حضور وانصراف per day ----
  const driverDailyMap = new Map();
  const driverMap = new Map();
  for (const row of rows) {
    const driver = row.driver || "غير محدد";
    const date = row.date || "غير محدد";
    const dayKey = `${date}|${driver}`;

    if (!driverDailyMap.has(dayKey)) {
      driverDailyMap.set(dayKey, {
        date,
        driver,
        records: 0,
        trips: 0,
        distance: 0,
        fuel: 0,
        cost: 0,
        shifts: new Set(),
        vehicles: new Set(),
        checkIn: null,
        checkOut: null,
        startOdometer: null,
        endOdometer: null,
      });
    }
    const day = driverDailyMap.get(dayKey);
    day.records += 1;
    if (row.shift) day.shifts.add(row.shift);
    if (row.vehicle) day.vehicles.add(row.vehicle);
    if (row.isTrip) {
      day.trips += 1;
      day.distance += row.distance;
    }
    if (Number.isFinite(row.fuel) && row.fuel > 0) day.fuel += row.fuel;
    if (Number.isFinite(row.cost)) day.cost += row.cost;
    if (day.checkIn === null) {
      day.checkIn = row.shift || "—";
      day.startOdometer = row.start;
    }
    day.checkOut = row.shift || "—";
    day.endOdometer = row.end;

    if (!driverMap.has(driver)) {
      driverMap.set(driver, {
        driver,
        records: 0,
        trips: 0,
        distance: 0,
        fuel: 0,
        cost: 0,
        days: new Set(),
        shifts: new Set(),
        vehicles: new Set(),
      });
    }
    const d = driverMap.get(driver);
    d.records += 1;
    d.days.add(date);
    if (row.shift) d.shifts.add(row.shift);
    if (row.vehicle) d.vehicles.add(row.vehicle);
    if (row.isTrip) {
      d.trips += 1;
      d.distance += row.distance;
    }
    if (Number.isFinite(row.fuel) && row.fuel > 0) d.fuel += row.fuel;
    if (Number.isFinite(row.cost)) d.cost += row.cost;
  }

  const driverDaily = [...driverDailyMap.values()]
    .map((item) => ({
      ...item,
      shifts: [...item.shifts].join("، ") || "—",
      vehicles: [...item.vehicles].join("، ") || "—",
    }))
    .sort((a, b) => {
      const c = a.date.localeCompare(b.date);
      return c !== 0 ? c : a.driver.localeCompare(b.driver, "ar");
    });

  const byDriver = [...driverMap.values()]
    .map((item) => ({
      ...item,
      days: item.days.size,
      shifts: [...item.shifts].join("، ") || "—",
      vehicles: [...item.vehicles].join("، ") || "—",
      efficiency: safeEfficiency(item.distance, item.fuel),
      costPerLiter: item.fuel > 0 ? item.cost / item.fuel : null,
      averageDailyDistance: item.days.size ? item.distance / item.days.size : null,
    }))
    .sort((a, b) => b.distance - a.distance || a.driver.localeCompare(b.driver, "ar"));

  return {
    rows,
    records: rows.length,
    tripCount: trips.length,
    invalidCount: invalid.length,
    vehicleCount: vehicleMap.size,
    driverCount: driverMap.size,
    totalDistance,
    totalFuel,
    totalCost,
    fuelCost,
    fuelLiters,
    totalKmRaw,
    efficiency: safeEfficiency(totalDistance, totalFuel),
    costPerKm: totalDistance > 0 ? totalCost / totalDistance : null,
    costPerLiter,
    averageTrip: trips.length ? totalDistance / trips.length : null,
    byVehicle,
    byDay,
    byDriver,
    driverDaily,
    invalidRows: invalid,
  };
}
