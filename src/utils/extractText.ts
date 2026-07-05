export async function extractTextFromFile(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<string> {

  if (mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) {
    // Import from lib directly to avoid pdf-parse's index.js self-test
    // which tries to read ./test/data/05-versions-space.pdf at import time.
    const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default as (buf: Buffer) => Promise<{ text: string }>;
    const result = await pdfParse(buffer);
    return result.text.trim();
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    fileName.toLowerCase().endsWith(".docx")
  ) {
    const mammoth = (await import("mammoth")) as {
      extractRawText: (opts: { buffer: Buffer }) => Promise<{ value: string }>;
    };
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }

  if (
    mimeType === "text/plain" ||
    mimeType === "text/markdown" ||
    fileName.toLowerCase().match(/\.(txt|md)$/)
  ) {
    return buffer.toString("utf-8").trim();
  }

  throw new Error(`Unsupported file type: ${mimeType}. Supported: PDF, DOCX, TXT`);
}
