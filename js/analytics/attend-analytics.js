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

  // Unique employees (individuals)
  const employeeMap = groupBy(rows, (row) => row.employee);
  const uniqueEmployees = employeeMap.size;

  // Categorize records by attendance status
  const presentRecords = rows.filter((row) => row.isPresent);
  const lateRecords = rows.filter((row) => row.isLate);
  const absentWithPermissionRecords = rows.filter((row) =>
    row.attendanceStatus === "absent_with_permission"
  );
  const absentWithoutPermissionRecords = rows.filter(
    (row) => row.attendanceStatus === "absent_without_permission"
  );

  const validRecords = rows.filter((row) => row.isValid);
  const invalidRecords = rows.filter((row) => !row.isValid);

  // Total trips only from present/late records (not from absences)
  const totalTrips = sum(
    validRecords.map((row) => row.trips).filter((value) => Number.isFinite(value)),
  );

  // Attendance rate: valid records / total records
  const attendanceRate =
    totalRecords > 0 ? (validRecords.length / totalRecords) * 100 : null;

  // Active employees (those with at least one valid record)
  const activeEmployeeCount = new Set(validRecords.map((row) => row.employee)).size;

  // Group by date for trends
  const dayMap = groupBy(rows, (row) => row.date || "غير محدد");
  const byDay = [...dayMap.entries()]
    .map(([date, dayRows]) => {
      const validDayRows = dayRows.filter((row) => row.isValid);
      return {
        date,
        records: dayRows.length,
        validRecords: validDayRows.length,
        presentRecords: dayRows.filter((row) => row.isPresent).length,
        lateRecords: dayRows.filter((row) => row.isLate).length,
        absentRecords: dayRows.filter((row) => row.isAbsent).length,
        trips: sum(
          validDayRows.map((row) => row.trips).filter((value) => Number.isFinite(value)),
        ),
        employees: new Set(validDayRows.map((row) => row.employee)).size,
        attendanceRate:
          dayRows.length > 0 ? (validDayRows.length / dayRows.length) * 100 : null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Group by employee
  const byEmployee = [...employeeMap.entries()]
    .map(([employee, employeeRows]) => {
      const validEmployeeRows = employeeRows.filter((row) => row.isValid);
      return {
        employee,
        records: employeeRows.length,
        validRecords: validEmployeeRows.length,
        presentRecords: employeeRows.filter((row) => row.isPresent).length,
        lateRecords: employeeRows.filter((row) => row.isLate).length,
        absentRecords: employeeRows.filter((row) => row.isAbsent).length,
        trips: sum(
          validEmployeeRows.map((row) => row.trips).filter((value) => Number.isFinite(value)),
        ),
        attendanceRate:
          employeeRows.length > 0
            ? (validEmployeeRows.length / employeeRows.length) * 100
            : null,
        days: new Set(employeeRows.map((row) => row.date).filter(Boolean)).size,
        shifts: new Set(employeeRows.map((row) => row.shift).filter(Boolean)).size,
      };
    })
    .sort((a, b) => b.trips - a.trips || a.employee.localeCompare(b.employee, "ar"));

  // Group by shift
  const shiftMap = groupBy(rows, (row) => row.shift || "غير محدد");
  const byShift = [...shiftMap.entries()]
    .map(([shift, shiftRows]) => {
      const validShiftRows = shiftRows.filter((row) => row.isValid);
      return {
        shift,
        records: shiftRows.length,
        validRecords: validShiftRows.length,
        presentRecords: shiftRows.filter((row) => row.isPresent).length,
        lateRecords: shiftRows.filter((row) => row.isLate).length,
        absentRecords: shiftRows.filter((row) => row.isAbsent).length,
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
    uniqueEmployees,
    validRecords: validRecords.length,
    invalidRecords: invalidRecords.length,
    presentRecords: presentRecords.length,
    lateRecords: lateRecords.length,
    absentWithPermissionRecords: absentWithPermissionRecords.length,
    absentWithoutPermissionRecords: absentWithoutPermissionRecords.length,
    totalTrips,
    attendanceRate,
    activeEmployeeCount,
    topEmployee: byEmployee[0] || null,
    byDay,
    byEmployee,
    byShift,
    invalidRows: invalidRecords,
  };
}

export function attendShare(summary, employeeName) {
  const item = summary.byEmployee.find((entry) => entry.employee === employeeName);
  return item?.attendanceRate ?? null;
}
