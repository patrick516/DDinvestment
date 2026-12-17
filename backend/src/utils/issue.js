// Builds a buyer document (quotation / receipt / invoice) as a PDF,
// uploads it to Cloudinary and saves it in the Document archive.
const PDFDocument = require("pdfkit");
const creditPdf = require("./creditPdf");
const { uploadPdf } = require("./cloudPdf");
const { getShop } = require("./settings");
const wa = require("./whatsapp");
const Document = require("../models/Document");

// Returns { url, whatsappUrl } or null when the upload fails. Never throws:
// a loan or payment must not fail just because a PDF could not be made.
exports.issueDocument = async (kind, credit, opts = {}) => {
  try {
    const shop = await getShop();
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const pdf = creditPdf.toBuffer(doc);
    if (kind === "quotation") creditPdf.drawQuotation(doc, credit, shop);
    else if (kind === "receipt")
      creditPdf.drawReceipt(doc, credit, shop, opts.amount || 0, opts.balance || 0);
    else creditPdf.drawInvoice(doc, credit, shop);
    doc.end();

    const file = await uploadPdf(
      await pdf,
      `${kind}-${credit._id}-${Date.now()}.pdf`,
      "dd-investment/documents",
    );
    const url = file.secure_url;

    await Document.create({
      kind,
      sale: credit._id,
      buyer: {
        firstName: credit.buyer.firstName,
        lastName: credit.buyer.lastName || "",
        phone: credit.buyer.phone,
      },
      amount:
        kind === "receipt" ? opts.amount || 0 : credit.total,
      balance: opts.balance !== undefined ? opts.balance : credit.balance,
      url,
      createdBy: opts.userId,
    });

    const message =
      kind === "quotation"
        ? wa.quotationMessage(credit)
        : kind === "receipt"
          ? wa.receiptMessage(credit, opts.amount || 0, opts.balance || 0)
          : wa.invoiceMessage(credit);

    return { url, whatsappUrl: wa.waLink(credit.buyer.phone, message) };
  } catch (err) {
    console.error(`Could not issue ${kind}:`, err.message);
    return null;
  }
};
