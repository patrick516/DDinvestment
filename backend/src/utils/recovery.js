const Product = require("../models/Product");
const Loss = require("../models/Loss");

// El dinero recuperado se coloca primero en la pérdida más antigua abierta,
// para cerrar el hueco viejo antes que el nuevo. Devuelve cuánto se colocó.
exports.credit = async (productId, amount) => {
  let left = Number(amount) || 0;
  if (left <= 0) return 0;

  const open = await Loss.find({ product: productId, status: "open" }).sort({
    date: 1,
  });

  for (const loss of open) {
    if (left <= 0) break;
    const stillOwed = loss.amount - loss.recovered;
    if (stillOwed <= 0) continue;

    const placed = Math.min(stillOwed, left);
    loss.recovered += placed;
    left -= placed;

    if (loss.recovered >= loss.amount) {
      loss.status = "closed";
      loss.closedVia = "price uplift";
      loss.closedAt = new Date();
    }
    await loss.save();
  }

  return Number(amount) - left;
};

// Devuelve la bebida a su precio normal. Se escribe directo en la base de
// datos para no sobrescribir nada más de la bebida.
exports.revert = async (product) => {
  if (!product || !product.recovery) return false;

  const normalPrice = product.recovery.basePrice;
  const update = { $unset: { recovery: "" } };
  if (typeof normalPrice === "number") update.$set = { sellingPrice: normalPrice };

  await Product.updateOne({ _id: product._id }, update);

  if (typeof normalPrice === "number") product.sellingPrice = normalPrice;
  if (typeof product.set === "function") product.set("recovery", undefined);
  else delete product.recovery;
  return true;
};

// El plan tenía fecha de cierre y esa fecha ya pasó
exports.revertIfDue = async (product) => {
  const endsAt = product && product.recovery && product.recovery.endsAt;
  if (!endsAt || new Date(endsAt).getTime() > Date.now()) return false;
  return exports.revert(product);
};

// La idea central: cuando el dinero ya se ganó, el precio vuelve solo
exports.settle = async (productId) => {
  const stillOpen = await Loss.countDocuments({
    product: productId,
    status: "open",
  });
  if (stillOpen > 0) return false;

  const product = await Product.findById(productId);
  if (!product || !product.recovery) return false;
  return exports.revert(product);
};

// Cuánto queda por recuperar en esta bebida, para los mensajes
exports.remainingOn = async (productId) => {
  const open = await Loss.find({ product: productId, status: "open" });
  return open.reduce((sum, l) => sum + Math.max(0, l.amount - l.recovered), 0);
};
