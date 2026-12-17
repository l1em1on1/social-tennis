using System.IO.Compression;
using System.Xml.Linq;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// An .xlsx made in code, for a Club's Past results: its sheets' rows, from row 1, each cell text, a number or a date as
/// Excel keeps them (text in the shared strings, a date as a serial number styled as a date). A null row is one the file
/// leaves out, and a null cell one it leaves empty.
/// </summary>
internal sealed class TestWorkbook
{
    private static readonly XNamespace Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static readonly XNamespace Relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
    private static readonly XNamespace R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private const string Package = "application/vnd.openxmlformats-officedocument.spreadsheetml";

    private readonly List<(string Name, object?[]?[] Rows)> sheets = [];

    public TestWorkbook Sheet(string name, params object?[]?[] rows)
    {
        sheets.Add((name, rows));
        return this;
    }

    public byte[] ToBytes()
    {
        var strings = new List<string>();
        using var file = new MemoryStream();
        using (var zip = new ZipArchive(file, ZipArchiveMode.Create))
        {
            void Part(string path, XElement root)
            {
                using var stream = zip.CreateEntry(path).Open();
                new XDocument(new XDeclaration("1.0", "UTF-8", "yes"), root).Save(stream);
            }

            var numbers = Enumerable.Range(1, sheets.Count).ToList();
            Part("[Content_Types].xml", new XElement(
                (XNamespace)"http://schemas.openxmlformats.org/package/2006/content-types" + "Types",
                Default("rels", "application/vnd.openxmlformats-package.relationships+xml"),
                Default("xml", "application/xml"),
                Override("/xl/workbook.xml", $"{Package}.sheet.main+xml"),
                Override("/xl/styles.xml", $"{Package}.styles+xml"),
                Override("/xl/sharedStrings.xml", $"{Package}.sharedStrings+xml"),
                numbers.Select(n => Override($"/xl/worksheets/sheet{n}.xml", $"{Package}.worksheet+xml"))));
            Part("_rels/.rels", new XElement(
                Relationships + "Relationships",
                Relationship("rId1", "officeDocument", "xl/workbook.xml")));
            Part("xl/workbook.xml", new XElement(
                Main + "workbook",
                new XAttribute(XNamespace.Xmlns + "r", R),
                new XElement(Main + "sheets", numbers.Select(n => new XElement(
                    Main + "sheet",
                    new XAttribute("name", sheets[n - 1].Name),
                    new XAttribute("sheetId", n),
                    new XAttribute(R + "id", $"rId{n}"))))));
            Part("xl/_rels/workbook.xml.rels", new XElement(
                Relationships + "Relationships",
                numbers.Select(n => Relationship($"rId{n}", "worksheet", $"worksheets/sheet{n}.xml")),
                Relationship("rIdStyles", "styles", "styles.xml"),
                Relationship("rIdStrings", "sharedStrings", "sharedStrings.xml")));
            // Style 1 is Excel's short date (number format 14), as a date cell has.
            Part("xl/styles.xml", new XElement(
                Main + "styleSheet",
                new XElement(Main + "fonts", new XElement(Main + "font")),
                new XElement(Main + "fills", new XElement(Main + "fill")),
                new XElement(Main + "borders", new XElement(Main + "border")),
                new XElement(Main + "cellStyleXfs", new XElement(Main + "xf")),
                new XElement(
                    Main + "cellXfs",
                    new XElement(Main + "xf", new XAttribute("numFmtId", 0)),
                    new XElement(Main + "xf", new XAttribute("numFmtId", 14), new XAttribute("applyNumberFormat", 1)))));
            foreach (var n in numbers)
            {
                Part($"xl/worksheets/sheet{n}.xml", new XElement(
                    Main + "worksheet",
                    new XElement(Main + "sheetData", sheets[n - 1].Rows
                        .Select((cells, i) => (cells, Row: i + 1))
                        .Where(row => row.cells is not null)
                        .Select(row => new XElement(
                            Main + "row",
                            new XAttribute("r", row.Row),
                            row.cells!.Select((value, column) => Cell(value, $"{(char)('A' + column)}{row.Row}", strings)))))));
            }

            Part("xl/sharedStrings.xml", new XElement(
                Main + "sst",
                strings.Select(text => new XElement(Main + "si", new XElement(Main + "t", new XAttribute(XNamespace.Xml + "space", "preserve"), text)))));
        }

        return file.ToArray();
    }

    private static XElement? Cell(object? value, string reference, List<string> strings) => value switch
    {
        null => null,
        string text => new XElement(Main + "c", new XAttribute("r", reference), new XAttribute("t", "s"), new XElement(Main + "v", Shared(text, strings))),
        DateOnly date => new XElement(
            Main + "c",
            new XAttribute("r", reference),
            new XAttribute("s", 1),
            new XElement(Main + "v", date.DayNumber - new DateOnly(1899, 12, 30).DayNumber)),
        int or double => new XElement(Main + "c", new XAttribute("r", reference), new XElement(Main + "v", Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture))),
        _ => throw new ArgumentException($"A cell can't be a {value.GetType().Name}.", nameof(value)),
    };

    private static int Shared(string text, List<string> strings)
    {
        strings.Add(text);
        return strings.Count - 1;
    }

    private static XElement Default(string extension, string type) =>
        new((XNamespace)"http://schemas.openxmlformats.org/package/2006/content-types" + "Default", new XAttribute("Extension", extension), new XAttribute("ContentType", type));

    private static XElement Override(string part, string type) =>
        new((XNamespace)"http://schemas.openxmlformats.org/package/2006/content-types" + "Override", new XAttribute("PartName", part), new XAttribute("ContentType", type));

    private static XElement Relationship(string id, string type, string target) =>
        new(
            Relationships + "Relationship",
            new XAttribute("Id", id),
            new XAttribute("Type", $"http://schemas.openxmlformats.org/officeDocument/2006/relationships/{type}"),
            new XAttribute("Target", target));
}
