using System.Globalization;
using System.IO.Compression;
using System.Xml;
using ExcelDataReader;
using ExcelDataReader.Exceptions;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Features.PastResults;

/// <summary>
/// Reads a Club's Past results from its spreadsheet as the Club keeps it: an .xlsx with a "Doubles results" sheet, a
/// "Singles results" sheet or both, each read by column position, its row 1 headers. A row with nothing in the columns
/// read is skipped; any other is read, or refused with its reason (<see cref="PastResultRefusalReason"/>).
/// </summary>
/// <remarks>
/// <list type="bullet">
/// <item><b>Doubles results:</b> the date (a date), home A, home B, a "V" column (not read), away A, away B, home games,
/// away games.</item>
/// <item><b>Singles results:</b> the date (a date, or text such as "Friday, 19 December 2025"), home, away, home games,
/// away games.</item>
/// </list>
/// </remarks>
internal static class PastResultsWorkbook
{
    /// <summary>
    /// The largest file read: a year of a Club's results is about 70 KB, so this fits the two years a row may go back,
    /// several times over. The web's server actions take a body of 1 MB at most (Next.js docs,
    /// <c>serverActions.bodySizeLimit</c>), so a larger file wouldn't reach here.
    /// </summary>
    public const int MaxBytes = 1_000_000;

    /// <summary>
    /// The most an .xlsx's parts may hold unpacked, as the archive declares it: a spreadsheet's text packs to about a
    /// tenth, so this is room enough, and a small file that unpacks to far more is refused before it's read.
    /// </summary>
    public const long MaxUnpackedBytes = 40L * MaxBytes;

    /// <summary>
    /// The most rows read, both sheets together: a year of a Club's results is about 1,600, so two years' fit with room
    /// to spare, and a preview's list of refusals stays one a page can show.
    /// </summary>
    public const int MaxRows = 5_000;

    /// <summary>The most games one Side can have won in a set, as a cell's whole number.</summary>
    public const int MaxGames = 99;

    /// <summary>How far back a row may go: a Rating moves with recent results, so older ones are refused.</summary>
    public const int MaxYearsBack = 2;

    /// <summary>The text forms a date takes, as in "Friday, 19 December 2025".</summary>
    private static readonly string[] DateTexts = ["dddd, d MMMM yyyy", "d MMMM yyyy"];

    private static readonly Layout[] Layouts =
    [
        new("Doubles results", PastResultSheet.Doubles, Date: 0, Home: [1, 2], Away: [4, 5], HomeGames: 6, AwayGames: 7),
        new("Singles results", PastResultSheet.Singles, Date: 0, Home: [1], Away: [2], HomeGames: 3, AwayGames: 4),
    ];

    /// <summary>What a file's rows say, or else why the file couldn't be read at all, for the Admin.</summary>
    public static Read ReadFrom(Stream file, DateOnly today)
    {
        try
        {
            if (UnpacksTooFar(file))
            {
                return Unreadable($"This file unpacks to more than {MaxUnpackedBytes / MaxBytes:N0} MB, so it isn't one we can read.");
            }

            file.Position = 0;
            using var reader = ExcelReaderFactory.CreateOpenXmlReader(file, new ExcelReaderConfiguration { LeaveOpen = true });
            return ReadSheets(reader, today);
        }
        catch (Exception unreadable) when (unreadable is InvalidDataException or ExcelReaderException or XmlException)
        {
            return Unreadable("This isn't an .xlsx file we can read. Save the spreadsheet as an Excel workbook (.xlsx), then try again.");
        }
    }

    /// <summary>Whether the archive's parts declare more than <see cref="MaxUnpackedBytes"/> unpacked.</summary>
    private static bool UnpacksTooFar(Stream file)
    {
        using var archive = new ZipArchive(file, ZipArchiveMode.Read, leaveOpen: true);
        return archive.Entries.Sum(entry => entry.Length) > MaxUnpackedBytes;
    }

    private static Read ReadSheets(IExcelDataReader reader, DateOnly today)
    {
        var results = new List<PastResult>();
        var refusals = new List<PastResultRefusal>();
        var sheets = 0;
        do
        {
            if (Layouts.FirstOrDefault(l => string.Equals(l.Name, reader.Name?.Trim(), StringComparison.OrdinalIgnoreCase)) is not { } layout)
            {
                continue;
            }

            sheets++;
            // Read returns every row up to the last, an empty one included, so its count is the spreadsheet's row number.
            for (var row = 1; reader.Read(); row++)
            {
                var cells = layout.Columns.ToDictionary(i => i, i => i < reader.FieldCount ? Blank(reader.GetValue(i)) : null);
                if (row == 1 || cells.Values.All(cell => cell is null))
                {
                    continue;
                }

                if (results.Count + refusals.Count == MaxRows)
                {
                    return Unreadable($"This file has more than {MaxRows:N0} results. Leave out the oldest, then try again.");
                }

                var (result, reason) = RowOf(layout, cells, today);
                if (result is not null)
                {
                    result.Row = row;
                    results.Add(result);
                }
                else
                {
                    refusals.Add(new PastResultRefusal { Sheet = layout.Sheet, Row = row, Reason = reason });
                }
            }
        }
        while (reader.NextResult());

        return sheets == 0
            ? Unreadable("This file has no sheet called \"Doubles results\" or \"Singles results\", so there's nothing to read.")
            : new Read(results, refusals, Problem: null);
    }

    /// <summary>One row's game, or why it's refused: the first thing wrong, from the date across to the games.</summary>
    private static (PastResult? Result, PastResultRefusalReason Reason) RowOf(Layout layout, Dictionary<int, object?> cells, DateOnly today)
    {
        var playedOn = DateOf(cells[layout.Date]);
        if (playedOn.Reason is { } dateReason)
        {
            return (null, dateReason);
        }

        var home = layout.Home.Select(i => NameOf(cells[i])).ToList();
        var away = layout.Away.Select(i => NameOf(cells[i])).ToList();
        if (home.Concat(away).Select(n => n.Reason).FirstOrDefault(r => r is not null) is { } nameReason)
        {
            return (null, nameReason);
        }

        var homeGames = GamesOf(cells[layout.HomeGames]);
        var awayGames = GamesOf(cells[layout.AwayGames]);
        if ((homeGames.Reason ?? awayGames.Reason) is { } gamesReason)
        {
            return (null, gamesReason);
        }

        var names = home.Concat(away).Select(n => PastResultNames.KeyOf(n.Name!)).ToList();
        if (names.Distinct(StringComparer.OrdinalIgnoreCase).Count() < names.Count)
        {
            return (null, PastResultRefusalReason.SamePersonTwice);
        }

        var date = playedOn.Date!.Value;
        if (date > today)
        {
            return (null, PastResultRefusalReason.DateInFuture);
        }

        if (date < today.AddYears(-MaxYearsBack))
        {
            return (null, PastResultRefusalReason.DateTooOld);
        }

        return (new PastResult
        {
            Sheet = layout.Sheet,
            PlayedOn = date,
            Home = [.. home.Select(n => n.Name!)],
            Away = [.. away.Select(n => n.Name!)],
            HomeGames = homeGames.Games!.Value,
            AwayGames = awayGames.Games!.Value,
        }, default);
    }

    /// <summary>A cell's value, or none for an empty cell or one of spaces only.</summary>
    private static object? Blank(object? value) => value is DBNull or null || value is string text && string.IsNullOrWhiteSpace(text) ? null : value;

    private static (DateOnly? Date, PastResultRefusalReason? Reason) DateOf(object? cell) => cell switch
    {
        null => (null, PastResultRefusalReason.DateMissing),
        DateTime date => (DateOnly.FromDateTime(date), null),
        string text when DateTime.TryParseExact(
            PastResultNames.KeyOf(text), DateTexts, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) =>
            (DateOnly.FromDateTime(date), null),
        _ => (null, PastResultRefusalReason.WrongKind),
    };

    /// <summary>A name as typed: text, and no longer than a Player's may be once its spaces are collapsed.</summary>
    private static (string? Name, PastResultRefusalReason? Reason) NameOf(object? cell) => cell switch
    {
        null => (null, PastResultRefusalReason.PlayerMissing),
        string name when PastResultNames.KeyOf(name).Length <= Player.NameMaxLength => (name, null),
        _ => (null, PastResultRefusalReason.WrongKind),
    };

    private static (int? Games, PastResultRefusalReason? Reason) GamesOf(object? cell) => cell switch
    {
        null => (null, PastResultRefusalReason.ScoreMissing),
        double games when games is >= 0 and <= MaxGames && games == Math.Floor(games) => ((int)games, null),
        int games when games is >= 0 and <= MaxGames => (games, null),
        _ => (null, PastResultRefusalReason.WrongKind),
    };

    private static Read Unreadable(string problem) => new([], [], problem);

    /// <summary>A file's rows: those read, those refused, or else why none could be.</summary>
    public sealed record Read(IReadOnlyList<PastResult> Results, IReadOnlyList<PastResultRefusal> Refusals, string? Problem);

    /// <summary>Where a sheet's cells are, by their column from 0.</summary>
    private sealed record Layout(string Name, PastResultSheet Sheet, int Date, int[] Home, int[] Away, int HomeGames, int AwayGames)
    {
        public IEnumerable<int> Columns => [Date, .. Home, .. Away, HomeGames, AwayGames];
    }
}
