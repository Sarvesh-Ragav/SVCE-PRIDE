// Minimal .xlsx reader for the browser: unzips the workbook and returns each sheet's cell values.
// Handles shared strings, inline strings, numbers and the cached result of formulas. No dependencies.

const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const u16 = (view, at) => view.getUint16(at, true);
const u32 = (view, at) => view.getUint32(at, true);
const decoder = new TextDecoder("utf-8");

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads the zip directory and returns a function that extracts one file by name. */
function openZip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 70000); i -= 1) {
    if (u32(view, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("This is not an Excel (.xlsx) file.");
  const count = u16(view, end + 10);
  let at = u32(view, end + 16);
  const files = new Map();
  for (let n = 0; n < count; n += 1) {
    if (u32(view, at) !== 0x02014b50) throw new Error("The Excel file is damaged.");
    const method = u16(view, at + 10);
    const compressed = u32(view, at + 20);
    const nameLength = u16(view, at + 28);
    const extraLength = u16(view, at + 30);
    const commentLength = u16(view, at + 32);
    const offset = u32(view, at + 42);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    files.set(name, { method, compressed, offset });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return async (name) => {
    const entry = files.get(name);
    if (!entry) return null;
    const local = entry.offset;
    const start = local + 30 + u16(view, local + 26) + u16(view, local + 28);
    const data = bytes.subarray(start, start + entry.compressed);
    if (entry.method === 0) return decoder.decode(data);
    if (entry.method === 8) return decoder.decode(await inflate(data));
    throw new Error("This Excel file uses an unsupported format.");
  };
}

const parseXml = (text) => {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("The Excel file is damaged.");
  return doc;
};
const all = (node, name) => Array.from(node.getElementsByTagNameNS("*", name));

function textOf(node) {
  // Concatenate <t> runs, skipping phonetic hints.
  return all(node, "t")
    .filter((t) => {
      for (let p = t.parentNode; p && p !== node; p = p.parentNode) if (p.localName === "rPh") return false;
      return true;
    })
    .map((t) => t.textContent)
    .join("");
}

function columnIndex(ref) {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() || "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Returns [{ name, rows: [{ row, cells: [] }] }]: cells are strings or numbers, indexed from column A = 0.
 */
export async function readWorkbook(arrayBuffer) {
  const read = openZip(arrayBuffer);
  const workbookXml = await read("xl/workbook.xml");
  if (!workbookXml) throw new Error("This is not an Excel (.xlsx) file.");
  const relsXml = await read("xl/_rels/workbook.xml.rels");
  const targets = new Map(
    all(parseXml(relsXml), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")])
  );

  const sharedXml = await read("xl/sharedStrings.xml");
  const shared = sharedXml ? all(parseXml(sharedXml), "si").map(textOf) : [];

  const sheets = [];
  for (const sheet of all(parseXml(workbookXml), "sheet")) {
    const id = sheet.getAttributeNS(NS_REL, "id") || sheet.getAttribute("r:id");
    let target = targets.get(id) || "";
    target = target.replace(/^\//, "");
    if (!target.startsWith("xl/")) target = `xl/${target}`;
    const xml = await read(target);
    if (!xml) continue;
    const rows = [];
    for (const row of all(parseXml(xml), "row")) {
      const cells = [];
      for (const c of all(row, "c")) {
        const type = c.getAttribute("t");
        const v = c.getElementsByTagNameNS("*", "v")[0]?.textContent;
        let value = null;
        if (type === "s") value = v == null ? null : shared[Number(v)] ?? null;
        else if (type === "inlineStr") value = textOf(c);
        else if (type === "str" || type === "e") value = v ?? null;
        else if (type === "b") value = v === "1";
        else if (v != null && v !== "") value = Number(v);
        if (value !== null && value !== "") cells[columnIndex(c.getAttribute("r") || "A1")] = value;
      }
      rows.push({ row: Number(row.getAttribute("r")), cells });
    }
    sheets.push({ name: sheet.getAttribute("name"), rows });
  }
  return sheets;
}
