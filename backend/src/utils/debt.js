// Split a payment across a person's open loans, oldest first — the way a
// shopkeeper settles a debt: the oldest bill goes down before the newer one.

// `sales` must already be sorted oldest first. Each entry needs a numeric
// `balance`. Returns [{ sale, amount }] for the sales that receive money.
// The total of the returned amounts never exceeds `amount`.
exports.allocatePayment = (sales, amount) => {
  const parts = [];
  let left = amount;
  for (const sale of sales) {
    if (left <= 0) break;
    const give = Math.min(sale.balance, left);
    if (give > 0) {
      parts.push({ sale, amount: give });
      left -= give;
    }
  }
  return parts;
};

// The person's total remaining balance across every open loan
exports.totalBalance = (sales) =>
  sales.reduce((sum, s) => sum + (s.balance || 0), 0);
