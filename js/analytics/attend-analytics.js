import { sum } from "../utils/number-utils.js";

function groupBy(rows, keyFn) {
  const map = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

export function summarizeAttend(rows) {
  const totalRecords = rows.length;

  // Unique drivers (individuals)
  const driverMap = groupBy(rows, (row) => row.driver);
  const uniqueDrivers = driverMap.size;

  // Valid trips (isValid = true)
  const validRecords = rows.filter((row) => row.isValid);
  const totalTrips = sum(
    validRecords.map((row) => row.trips).filter((value) => Number.isFinite(value)),
  );

  // Records without valid trips (considered as absence/missing)
  const invalidRecords = rows.filter((row) => !row.isValid);

  // Attendance rate: valid records / total records
  const attendanceRate =
    totalRecords > 0 ? (validRecords.length / totalRecords) * 100 : null;

  // Active drivers (those with at least one valid trip)
  const activeDrivers = validRecords.filter((row) => row.driver).length;
  const activeDriverCount = new Set(validRecords.map((row) => row.driver)).size;

  // Group by date for trends
  const dayMap = groupBy(rows, (row) => row.date || "غير محدد");
  const byDay = [...dayMap.entries()]
    .map(([date, dayRows]) => {
      const validDayRows = dayRows.filter((row) => row.isValid);
      return {
        date,
        records: dayRows.length,
        validRecords: validDayRows.length,
        trips: sum(
          validDayRows.map((row) => row.trips).filter((value) => Number.isFinite(value)),
        ),
        drivers: new Set(validDayRows.map((row) => row.driver)).size,
        attendanceRate:
          dayRows.length > 0 ? (validDayRows.length / dayRows.length) * 100 : null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Group by driver
  const byDriver = [...driverMap.entries()]
    .map(([driver, driverRows]) => {
      const validDriverRows = driverRows.filter((row) => row.isValid);
      return {
        driver,
        records: driverRows.length,
        validRecords: validDriverRows.length,
        trips: sum(
          validDriverRows.map((row) => row.trips).filter((value) => Number.isFinite(value)),
        ),
        attendanceRate:
          driverRows.length > 0
            ? (validDriverRows.length / driverRows.length) * 100
            : null,
        days: new Set(driverRows.map((row) => row.date).filter(Boolean)).size,
        shifts: new Set(driverRows.map((row) => row.shift).filter(Boolean)).size,
      };
    })
    .sort((a, b) => b.trips - a.trips || a.driver.localeCompare(b.driver, "ar"));

  // Group by shift
  const shiftMap = groupBy(rows, (row) => row.shift || "غير محدد");
  const byShift = [...shiftMap.entries()]
    .map(([shift, shiftRows]) => {
      const validShiftRows = shiftRows.filter((row) => row.isValid);
      return {
        shift,
        records: shiftRows.length,
        validRecords: validShiftRows.length,
        trips: sum(
          validShiftRows.map((row) => row.trips).filter((value) => Number.isFinite(value)),
        ),
        attendanceRate:
          shiftRows.length > 0 ? (validShiftRows.length / shiftRows.length) * 100 : null,
      };
    })
    .sort((a, b) => b.trips - a.trips || a.shift.localeCompare(b.shift, "ar"));

  return {
    rows,
    totalRecords,
    uniqueDrivers,
    validRecords: validRecords.length,
    invalidRecords: invalidRecords.length,
    totalTrips,
    attendanceRate,
    activeDriverCount,
    topDriver: byDriver[0] || null,
    byDay,
    byDriver,
    byShift,
    invalidRows: invalidRecords,
  };
}

export function attendShare(summary, driverName) {
  const item = summary.byDriver.find((entry) => entry.driver === driverName);
  return item?.attendanceRate ?? null;
}
