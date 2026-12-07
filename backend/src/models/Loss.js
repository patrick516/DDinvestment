const mongoose = require("mongoose");

// Una pieza que faltó en un conteo, y el dinero que la tienda tiene que
// recuperar. Se debe a precio de costo y se salda pieza por pieza.
const lossSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    // El conteo que la encontró faltante, para poder rastrear el caso
    count: { type: mongoose.Schema.Types.ObjectId, ref: "StockCount" },
    quantity: { type: Number, required: true, min: 1 },
    // Cuánto nos costó: piezas x precio de costo. Eso es lo que hay que ganar
    amount: { type: Number, required: true, min: 0 },
    // Cuánto ya se ha recuperado (ventas con recargo o un reembolso)
    recovered: { type: Number, default: 0, min: 0 },
    // Por qué desapareció: Roto, Robado, Vendido sin registro, ...
    reason: { type: String, trim: true },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    // Cómo se saldó: ganado con el precio, reembolsado, o asumido como pérdida
    closedVia: {
      type: String,
      enum: ["price uplift", "supplier claim", "accepted", ""],
      default: "",
    },
    closedAt: { type: Date },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

lossSchema.index({ product: 1, status: 1, date: 1 });

module.exports = mongoose.model("Loss", lossSchema);
