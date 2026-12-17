// Sending a buyer document on WhatsApp: share the actual PDF file when
// the browser can (the share sheet opens straight on WhatsApp), otherwise
// fall back to the prebuilt wa.me link with the message and a link to it.

// The message text is already encoded inside the wa.me link the backend built
const messageFrom = (whatsappUrl: string) => {
  try {
    return new URL(whatsappUrl).searchParams.get("text") ?? "";
  } catch {
    return "";
  }
};

export async function sendPdfOnWhatsApp(
  pdfUrl: string,
  whatsappUrl: string,
  filename: string,
): Promise<void> {
  if (pdfUrl && typeof navigator.share === "function") {
    try {
      const res = await fetch(pdfUrl);
      if (res.ok) {
        const file = new File([await res.blob()], filename, {
          type: "application/pdf",
        });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            text: messageFrom(whatsappUrl),
          });
          return;
        }
      }
    } catch (err) {
      // The buyer closing the share sheet is not an error: stop quietly
      if (err instanceof DOMException && err.name === "AbortError") return;
      // Any other failure falls through to the plain link below
    }
  }
  if (whatsappUrl) window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  else if (pdfUrl) window.open(pdfUrl, "_blank", "noopener,noreferrer");
}
