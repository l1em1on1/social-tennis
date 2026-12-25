import { crc32 } from "node:zlib";

/**
 * A Club's spreadsheet of Past results, made here as the API reads one (`PastResultsWorkbook.cs`): an .xlsx with just
 * a "Singles results" sheet, its row 1 headers, each row a date in words, two names and their games. Text goes in the
 * shared strings, as Excel keeps it. Every name a test gives is made up.
 */
export function singlesWorkbook(
  rows: readonly (readonly [day: Date, home: string, away: string, homeGames: number, awayGames: number])[],
): Buffer {
  const strings: string[] = [];
  /** A cell of text: its place in the shared strings, where it's added the first time. */
  const text = (value: string): string => {
    if (!strings.includes(value)) strings.push(value);
    return `<c t="s"><v>${strings.indexOf(value)}</v></c>`;
  };
  /** A cell with a number. */
  const number = (value: number): string => `<c><v>${value}</v></c>`;
  const sheetRows = [
    `<row>${["Date", "Home", "Away"].map(text).join("")}</row>`,
    ...rows.map(
      ([day, home, away, homeGames, awayGames]) =>
        `<row>${text(inWords(day))}${text(home)}${text(away)}${number(homeGames)}${number(awayGames)}</row>`,
    ),
  ];
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
  const officeRelationship = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const sheetml = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return zip({
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${sheetml}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${sheetml}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${sheetml}.sharedStrings+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${sheetml}.worksheet+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationship}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${officeRelationship}"><sheets><sheet name="Singles results" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${officeRelationship}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rIdStyles" Type="${officeRelationship}/styles" Target="styles.xml"/><Relationship Id="rIdStrings" Type="${officeRelationship}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${main}"><fonts><font/></fonts><fills><fill/></fills><borders><border/></borders><cellStyleXfs><xf/></cellStyleXfs><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>`,
    "xl/sharedStrings.xml": `<sst xmlns="${main}">${strings.map((value) => `<si><t>${value}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet xmlns="${main}"><sheetData>${sheetRows.join("")}</sheetData></worksheet>`,
  });
}

/** A day as the Singles sheet writes it: "Friday, 11 December 2026". */
function inWords(day: Date): string {
  /** One part of the date, in English: a calendar day, so read in UTC. */
  const part = (options: Intl.DateTimeFormatOptions): string => day.toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  return `${part({ weekday: "long" })}, ${part({ day: "numeric" })} ${part({ month: "long" })} ${part({ year: "numeric" })}`;
}

/** A zip of these files, each stored as it is (the format's method 0), which is all an .xlsx reader needs. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = Buffer.from(path);
    const data = Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`);
    // Version 2.0, no flags, stored, 1 January 1980, the CRC and both sizes.
    const fields = Buffer.alloc(26);
    fields.writeUInt16LE(20, 0);
    fields.writeUInt16LE(0x21, 8);
    fields.writeUInt32LE(crc32(data), 10);
    fields.writeUInt32LE(data.length, 14);
    fields.writeUInt32LE(data.length, 18);
    fields.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([signature(0x04034b50), fields, name, data]);
    const entry = Buffer.alloc(42);
    entry.writeUInt16LE(20, 0);
    fields.copy(entry, 2, 0, 26);
    entry.writeUInt32LE(offset, 38);
    central.push(Buffer.concat([signature(0x02014b50), entry, name]));
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(central.length, 4);
  end.writeUInt16LE(central.length, 6);
  end.writeUInt32LE(directory.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...locals, directory, signature(0x06054b50), end]);
}

/** The four bytes that open each part of a zip. */
function signature(value: number): Buffer {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}
