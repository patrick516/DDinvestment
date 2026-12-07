// The shop opens at 6 AM and closes at 8 PM (Malawi time)
const OPEN_HOUR = 6;
const CLOSE_HOUR = 23;
const RECON_HOUR = OPEN_HOUR - 1;
// The moment the business day containing "date" began: 6 AM
const dayStartFor = (date) => {
  const start = new Date(date);
  start.setHours(OPEN_HOUR, 0, 0, 0);
  // Before 6 AM we are still inside the previous business day
  if (date < start) start.setDate(start.getDate() - 1);
  return start;
};

// A date moved forward (or back, with a negative n) by n whole days
const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

// Is the shop open at this moment?
const isOpen = (date) =>
  date.getHours() >= OPEN_HOUR && date.getHours() < CLOSE_HOUR;

// Is it the reconciliation hour (5 AM to 6 AM)?
const isReconciling = (date) => date.getHours() === RECON_HOUR;

const closingDayStart = (date) =>
  isReconciling(date) ? dayStartFor(date) : addDays(dayStartFor(date), -1);

// "2026-12-06": the calendar date a business day started on
const dayKey = (start) => start.toLocaleDateString("en-CA");

module.exports = {
  OPEN_HOUR,
  CLOSE_HOUR,
  RECON_HOUR,
  dayStartFor,
  addDays,
  isOpen,
  isReconciling,
  closingDayStart,
  dayKey,
};
