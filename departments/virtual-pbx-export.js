const headings = ['Номер', 'Сценарий входящей связи', 'Комментарий', 'Дата покупки'];
const fileName = 'Номера виртуальной АТС';

function download(blob, extension, name = fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeCell(value) {
  const text = String(value ?? '');
  return /^[=+@-]/.test(text.trimStart()) ? "'" + text : text;
}

export function csvExport(rows, {columns = headings, name = fileName} = {}) {
  const csv = [columns, ...rows].map(row => row.map(value => '"' + safeCell(value).replaceAll('"', '""') + '"').join(';')).join('\r\n');
  download(new Blob(['\uFEFF', csv], {type: 'text/csv;charset=utf-8'}), 'csv', name);
}

export function sheetsContent(rows) {
  return [headings, ...rows].map(row => row.map(value => safeCell(value).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
}

function xmlText(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export async function xlsxExport(rows, {columns = headings, name = fileName, sheetName = 'Номера ВАТС'} = {}) {
  const {default: JSZip} = await import('jszip');
  const zip = new JSZip();
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const sheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file('_rels/.rels', `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="${xmlText(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`);
  const contents = [columns, ...rows].map((row, index) => {
    const cells = row.map((value, column) => `<c r="${String.fromCharCode(65 + column)}${index + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`);
    return `<row r="${index + 1}">${cells.join('')}</row>`;
  }).join('');
  zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${sheet}"><sheetData>${contents}</sheetData></worksheet>`);
  const blob = await zip.generateAsync({type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  download(blob, 'xlsx', name);
}
