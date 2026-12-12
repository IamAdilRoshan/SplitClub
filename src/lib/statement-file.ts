/** Browser side of statement import: open the chosen file and, for PDFs, pull out its text. */
import { fromPdf, fromSheet, type Piece, type Txn } from "./statement";

const LIMIT = 10 * 1024 * 1024;

/** The PDF is locked. `wrong` says a password was tried and refused. */
export class NeedsPassword extends Error {
  constructor(readonly wrong: boolean) {
    super("This PDF needs its password.");
  }
}

async function pdfPages(bytes: Uint8Array, password: string | undefined): Promise<Piece[][]> {
  // Loaded only when someone imports a PDF: it is big, and needs a real browser.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: bytes, ...(password && { password }) });
  try {
    const doc = await task.promise;
    const pages: Piece[][] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 100); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      pages.push(
        items.flatMap((i) =>
          "str" in i ? [{ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }] : [],
        ),
      );
    }
    return pages;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException")
      throw new NeedsPassword(Boolean(password));
    // Never pass the reader's own message on: it can quote the file.
    throw new Error("Couldn't read that PDF. Download it again, or try the CSV.");
  } finally {
    void task.destroy();
  }
}

export async function readStatement(file: File, password?: string): Promise<Txn[]> {
  if (file.size > LIMIT) throw new Error("That file is over 10 MB. Export a shorter period.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-")
    return fromPdf(await pdfPages(bytes, password));
  return fromSheet(bytes);
}
