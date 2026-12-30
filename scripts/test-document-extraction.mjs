import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { OfficeParser } from "officeparser";

const stream = "BT /F1 18 Tf 72 720 Td (GENESIS Mio document extraction test) Tj ET";
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`,
];

let pdf = "%PDF-1.4\n";
const offsets = [0];
for (let index = 0; index < objects.length; index += 1) {
  offsets.push(Buffer.byteLength(pdf, "ascii"));
  pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
}
const xrefOffset = Buffer.byteLength(pdf, "ascii");
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const offset of offsets.slice(1)) {
  pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

const ast = await OfficeParser.parseOffice(Buffer.from(pdf, "ascii"));
const result = await ast.to("text", {
  includeImages: false,
  textConfig: { preserveLayout: false, renderNotes: true },
});
assert.equal(typeof result.value, "string");
assert.match(result.value, /GENESIS Mio document extraction test/);
console.log("Document extraction smoke test passed.");
