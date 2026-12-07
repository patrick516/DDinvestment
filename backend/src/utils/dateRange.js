const getRange = (query) => {
  const now = new Date();
  let from;
  let to = now;
  if (query.fromTs) {
    return {
      from: new Date(query.fromTs),
      to: query.toTs ? new Date(query.toTs) : now,
    };
  }

  if (query.from) {
    from = new Date(query.from);
    if (query.to) {
      to = new Date(query.to);
      to.setHours(23, 59, 59, 999);
    }
  } else {
    from = new Date(now);
    from.setHours(0, 0, 0, 0);
    if (query.period === "week") {
      from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
    } else if (query.period === "month") {
      from.setDate(1);
    } else if (query.period === "year") {
      from.setMonth(0, 1);
    }
  }
  return { from, to };
};

module.exports = getRange;
