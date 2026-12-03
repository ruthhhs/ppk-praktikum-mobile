export type CsvRecord = Record<string, string>;

export type ParsedCsv = {
  headers: string[];
  rows: CsvRecord[];
};

function deteksiPemisah(text: string): string {
  let koma = 0;
  let titikKoma = 0;
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && (character === '\n' || character === '\r')) {
      break;
    } else if (!quoted && character === ',') {
      koma += 1;
    } else if (!quoted && character === ';') {
      titikKoma += 1;
    }
  }

  return titikKoma > koma ? ';' : ',';
}

export function parseCsv(content: string): ParsedCsv {
  const text = content.replace(/^\uFEFF/, '');
  const delimiter = deteksiPemisah(text);
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === delimiter) {
      record.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) {
    throw new Error('CSV memiliki tanda kutip yang belum ditutup.');
  }

  if (field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  while (records.length > 0 && records[records.length - 1].every((cell) => !cell.trim())) {
    records.pop();
  }

  const headerRow = records.shift();
  if (!headerRow || headerRow.every((header) => !header.trim())) {
    throw new Error('CSV tidak memiliki baris judul kolom.');
  }

  const headers = headerRow.map((header) => header.trim().toLowerCase());
  if (headers.some((header) => !header)) {
    throw new Error('Semua kolom pada baris judul harus memiliki nama.');
  }
  if (new Set(headers).size !== headers.length) {
    throw new Error('CSV memiliki nama kolom yang duplikat.');
  }

  const rows = records
    .filter((cells) => cells.some((cell) => cell.trim()))
    .map((cells, rowIndex) => {
      if (cells.length > headers.length) {
        throw new Error(`Jumlah kolom pada baris ${rowIndex + 2} melebihi judul CSV.`);
      }

      return Object.fromEntries(
        headers.map((header, index) => [header, (cells[index] ?? '').trim()]),
      );
    });

  return { headers, rows };
}