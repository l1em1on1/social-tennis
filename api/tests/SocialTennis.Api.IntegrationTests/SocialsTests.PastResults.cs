using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc;
using SocialTennis.Api.Domain;
using SocialTennis.Api.Features.PastResults.Contracts;
using SocialTennis.Api.Jobs;

namespace SocialTennis.Api.IntegrationTests;

/// <summary>
/// Here, since the nightly run works on every row there is, and these tests have a database of their own. Every name is
/// made up, and every file is made here (<see cref="TestWorkbook"/>).
/// </summary>
public partial class SocialsTests
{
    private static readonly object?[] DoublesHeaders = ["Date", "Home A", "Home B", "V", "Away A", "Away B", "Home games", "Away games"];

    /// <summary>Some blank, as the Club's are.</summary>
    private static readonly object?[] SinglesHeaders = ["Date", "Home", "Away", null, null];

    private static object?[] Doubles(object? date, object? homeA, object? homeB, object? awayA, object? awayB, object? home, object? away) =>
        [date, homeA, homeB, "V", awayA, awayB, home, away];

    private static string InWords(DateOnly date) => date.ToString("dddd, d MMMM yyyy", CultureInfo.InvariantCulture);

    private static TestWorkbook SinglesOnly(params object?[][] rows) => new TestWorkbook().Sheet("Singles results", [SinglesHeaders, .. rows]);

    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, Guid clubId, byte[] file)
    {
        using var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(file);
        content.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        form.Add(content, "file", "results.xlsx");
        return await client.PostAsync($"/clubs/{clubId}/past-results", form);
    }

    private async Task<Guid> PreviewAsync(Guid clubId, TestWorkbook workbook)
    {
        var uploaded = await UploadAsync(await factory.AdminClientAsync(), clubId, workbook.ToBytes());
        Assert.Equal(HttpStatusCode.Created, uploaded.StatusCode);
        Assert.Equal($"/clubs/{clubId}/past-results", uploaded.Headers.Location?.OriginalString);
        return (await uploaded.Content.ReadFromJsonAsync<UploadPastResultsResponse>())!.Id;
    }

    private static readonly SavePastResultsRequest NoChoices = new([], []);

    /// <summary>As the page does: a new name the choices leave out is someone new, with no Level.</summary>
    private async Task<HttpResponseMessage> SaveAsync(Guid clubId, Guid uploadId, SavePastResultsRequest? choices = null, Guid? socialId = null)
    {
        var query = socialId is null ? "" : $"?socialId={socialId}";
        var page = await (await factory.AdminClientAsync()).GetFromJsonAsync<GetPastResultsResponse>($"/clubs/{clubId}/past-results{query}");
        var said = choices ?? NoChoices;
        var decided = said.Levels.Select(l => l.Name).Concat(said.Picks.Select(p => p.Name)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var others = (page!.Preview?.NewNames ?? []).Where(name => !decided.Contains(name)).Select(name => new PastResultNameLevel(name, null));
        return await SaveExactlyAsync(clubId, uploadId, said with { Levels = [.. said.Levels, .. others] }, socialId);
    }

    /// <summary>Just these choices, whatever the page would ask now.</summary>
    private async Task<HttpResponseMessage> SaveExactlyAsync(Guid clubId, Guid uploadId, SavePastResultsRequest choices, Guid? socialId = null) =>
        await (await factory.AdminClientAsync()).PutAsJsonAsync(
            $"/clubs/{clubId}/past-results/{uploadId}" + (socialId is null ? "" : $"?socialId={socialId}"),
            choices);

    private async Task<Guid> SavedAsync(Guid clubId, TestWorkbook workbook, SavePastResultsRequest? choices = null)
    {
        var id = await PreviewAsync(clubId, workbook);
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, choices)).StatusCode);
        return id;
    }

    private async Task<GetPastResultsResponse> PastResultsAsync(Guid clubId) =>
        (await (await factory.AdminClientAsync()).GetFromJsonAsync<GetPastResultsResponse>($"/clubs/{clubId}/past-results"))!;

    [Fact]
    public async Task An_Admin_uploads_a_Clubs_past_results_looks_them_over_and_saves_replaces_and_removes_them()
    {
        var (clubId, manager) = await ClubAsync();
        var pat = await MemberAsync(manager, clubId, "Pat Sloe");
        var admin = await factory.AdminClientAsync();
        // Both sheets. Doubles: a row, an empty one, one the file leaves out, then another. Singles: its date in words.
        var first = new TestWorkbook()
            .Sheet(
                "Doubles results",
                DoublesHeaders,
                Doubles(Today.AddDays(-30), "Pat Sloe", "Ann Ash", "Bo Birch", "Cy Cedar", 6, 4),
                [null, " ", null],
                null,
                Doubles(Today.AddDays(-20), "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 9, 5))
            .Sheet("Singles results", SinglesHeaders, [InWords(Today.AddDays(-10)), "pat  SLOE", "Ed Elm", 6, 6]);

        var id = await PreviewAsync(clubId, first);

        // A preview: what was read, and how its names match today. Nothing is saved yet.
        var read = await PastResultsAsync(clubId);
        Assert.Null(read.Saved);
        Assert.Equal(
            (id, ClockedTestFactory.Start, 3, Today.AddDays(-30), Today.AddDays(-10), 6, 1),
            (read.Preview!.Id, read.Preview.UploadedAt, read.Preview.Counted, read.Preview.From!.Value, read.Preview.To!.Value, read.Preview.Names, read.Preview.Matched));
        Assert.Empty(read.Preview.Refused);
        Assert.Empty(read.Preview.SharedNames);
        Assert.Equal(["Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", "Ed Elm"], read.Preview.NewNames);

        // Nobody else may: not the Club's manager, nor a member.
        foreach (var other in new[] { manager, pat.Client })
        {
            Assert.Equal(HttpStatusCode.Forbidden, (await UploadAsync(other, clubId, first.ToBytes())).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.GetAsync($"/clubs/{clubId}/past-results")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.PutAsJsonAsync($"/clubs/{clubId}/past-results/{id}", NoChoices)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await other.DeleteAsync($"/clubs/{clubId}/past-results/{id}")).StatusCode);
        }

        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id)).StatusCode);
        read = await PastResultsAsync(clubId);
        Assert.Equal((id, (Guid?)null), (read.Saved!.Id, read.Preview?.Id));

        // Another upload is a preview beside it, and replaces the preview before it; saved, it replaces the first.
        var discarded = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Ed Elm", "Fay Fir", 6, 3]));
        var second = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Ed Elm", "Fay Fir", 3, 6]));
        read = await PastResultsAsync(clubId);
        Assert.Equal((id, second), (read.Saved!.Id, read.Preview!.Id));
        Assert.Equal(HttpStatusCode.NotFound, (await SaveAsync(clubId, discarded)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, second)).StatusCode);
        read = await PastResultsAsync(clubId);
        Assert.Equal((second, 1, (Guid?)null), (read.Saved!.Id, read.Saved.Counted, read.Preview?.Id));

        // Removed, it's gone, and removing it again changes nothing. A Club that isn't there is a 404.
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/clubs/{clubId}/past-results/{second}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/clubs/{clubId}/past-results/{second}")).StatusCode);
        read = await PastResultsAsync(clubId);
        Assert.Null(read.Saved);
        Assert.Null(read.Preview);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/clubs/{Guid.NewGuid()}/past-results")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await UploadAsync(admin, Guid.NewGuid(), first.ToBytes())).StatusCode);
    }

    [Fact]
    public async Task A_row_that_cant_be_read_is_refused_with_its_sheet_row_and_reason()
    {
        var (clubId, _) = await ClubAsync();
        var twoYearsBack = Today.AddYears(-2);
        var workbook = new TestWorkbook()
            .Sheet(
                "Doubles results",
                DoublesHeaders,
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", null, "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, null),
                Doubles(null, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", 12.5, "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6.5, 4),
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, "four"),
                Doubles(Today, "Ann Ash", "Bo Birch", "  ann   ASH ", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", "ann ash", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today.AddDays(1), "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(twoYearsBack, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(twoYearsBack.AddDays(-1), "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4),
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", -1, 4),
                Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", new string('x', Player.NameMaxLength + 1), 6, 4))
            .Sheet(
                "Singles results",
                SinglesHeaders,
                // A row the file leaves out: the rows after it keep the spreadsheet's numbers.
                null,
                ["Someday, 40 Smarch 2026", "Ann Ash", "Bo Birch", 6, 4],
                // Today's date, with tomorrow's day of the week: no such date.
                [InWords(Today).Replace(Today.DayOfWeek.ToString(), Today.AddDays(1).DayOfWeek.ToString(), StringComparison.Ordinal), "Ann Ash", "Bo Birch", 6, 4],
                [Iso(Today), "Ann Ash", "Bo Birch", 6, 4],
                [InWords(Today), "Ann Ash", 7, 6, 4],
                [Today, "Ann Ash", "Bo Birch", 6, 4]);

        await PreviewAsync(clubId, workbook);

        var preview = (await PastResultsAsync(clubId)).Preview!;
        // Doubles rows 2 and 12, two years back to the day, and the Singles date that's a date cell.
        Assert.Equal(3, preview.Counted);
        PastResultRefusalSummary OnDoubles(int row, PastResultRefusalReason reason) => new(PastResultSheet.Doubles, row, reason);
        PastResultRefusalSummary OnSingles(int row, PastResultRefusalReason reason) => new(PastResultSheet.Singles, row, reason);
        Assert.Equal(
            [
                OnDoubles(3, PastResultRefusalReason.PlayerMissing),
                OnDoubles(4, PastResultRefusalReason.ScoreMissing),
                OnDoubles(5, PastResultRefusalReason.DateMissing),
                OnDoubles(6, PastResultRefusalReason.WrongKind),
                OnDoubles(7, PastResultRefusalReason.WrongKind),
                OnDoubles(8, PastResultRefusalReason.WrongKind),
                OnDoubles(9, PastResultRefusalReason.SamePersonTwice),
                OnDoubles(10, PastResultRefusalReason.SamePersonTwice),
                OnDoubles(11, PastResultRefusalReason.DateInFuture),
                OnDoubles(13, PastResultRefusalReason.DateTooOld),
                OnDoubles(14, PastResultRefusalReason.WrongKind),
                OnDoubles(15, PastResultRefusalReason.WrongKind),
                OnSingles(3, PastResultRefusalReason.WrongKind),
                OnSingles(4, PastResultRefusalReason.WrongKind),
                OnSingles(5, PastResultRefusalReason.WrongKind),
                OnSingles(6, PastResultRefusalReason.WrongKind),
            ],
            preview.Refused);
    }

    [Fact]
    public async Task A_file_that_cant_be_read_is_refused_and_nothing_is_kept()
    {
        var (clubId, _) = await ClubAsync();
        var admin = await factory.AdminClientAsync();
        byte[][] unreadable =
        [
            "Date,Home,Away\n"u8.ToArray(),
            new TestWorkbook().Sheet("Results", DoublesHeaders, Doubles(Today, "Ann Ash", "Bo Birch", "Cy Cedar", "Di Damson", 6, 4)).ToBytes(),
            SinglesOnly([.. Enumerable.Repeat<object?[]>([InWords(Today), "Ann Ash", "Bo Birch", 6, 4], 5_001)]).ToBytes(),
            new byte[1_000_001],
        ];

        foreach (var file in unreadable)
        {
            var refused = await UploadAsync(admin, clubId, file);
            Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);
            Assert.Contains("file", (await refused.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors.Keys);
        }

        Assert.Null((await PastResultsAsync(clubId)).Preview);
    }

    [Fact]
    public async Task The_nightly_run_counts_saved_past_results_by_name_and_anyone_unmatched_from_no_Levels_start()
    {
        var (clubId, manager) = await ClubAsync();
        var mo = await MemberAsync(manager, clubId, "Mo Sloe", level: 4);
        // Today, after Mo's Level, Mo, at 1,700, loses to someone the Club doesn't know, at 1,500.
        var lost = SinglesOnly([InWords(Today), "  mO   SLOE ", "Stranger Danger", 4, 6]);

        var id = await PreviewAsync(clubId, lost);
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal(1_700, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId]);

        // Saved, it counts, Mo's name matched with its spaces and capitals.
        (await SaveAsync(clubId, id)).EnsureSuccessStatusCode();
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal(1_468, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId]);

        (await (await factory.AdminClientAsync()).DeleteAsync($"/clubs/{clubId}/past-results/{id}")).EnsureSuccessStatusCode();
        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());
        Assert.Equal(1_700, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId]);
    }

    [Fact]
    public async Task A_members_first_Level_counts_from_their_first_past_game_though_given_after_it()
    {
        var (clubId, manager) = await ClubAsync();
        // Mo's Level is given today, after the past result: Mo still plays it at 1,700. From no Level, and
        // moved by 200 after, losing it would leave Mo at 1,538.
        var mo = await MemberAsync(manager, clubId, "Mo Sloe", level: 4);
        await SavedAsync(clubId, SinglesOnly([InWords(Today.AddDays(-10)), "Mo Sloe", "Stranger Danger", 4, 6]));

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        Assert.Equal(1_468, (await WorkedOutAsync(manager, clubId, GameKind.Singles))[mo.PlayerId]);
    }

    [Fact]
    public async Task A_name_two_members_share_counts_for_the_one_the_Admin_picks_and_a_draw_is_half_a_win_each()
    {
        var (clubId, manager) = await ClubAsync();
        var sam = await MemberAsync(manager, clubId, "Sam Lee");
        var otherSam = await MemberAsync(manager, clubId, "sam lee");
        var dee = await MemberAsync(manager, clubId, "Dee Damson", level: 2);
        // Today, after Dee's Level: Sam Lee, at 1,500, beats someone new at 1,500. Dee, at 1,300, draws 5–5 with
        // someone at 1,500.
        var id = await PreviewAsync(clubId, SinglesOnly(
            [InWords(Today), "Sam  Lee", "Stranger Danger", 6, 0],
            [InWords(Today), "Dee Damson", "Someone Else", 5, 5]));

        // The preview lists the shared name with both of them, told apart by their email.
        var shared = Assert.Single((await PastResultsAsync(clubId)).Preview!.SharedNames);
        Assert.Equal("Sam Lee", shared.Name);
        Assert.Equal(new[] { sam.PlayerId, otherSam.PlayerId }.Order(), shared.Players.Select(p => p.PlayerId).Order());
        Assert.All(shared.Players, p => Assert.NotNull(p.Email));

        // Left unpicked, or picked from outside them, it isn't saved.
        foreach (var picks in new[] { Array.Empty<PastResultNamePick>(), [new("Sam Lee", dee.PlayerId)] })
        {
            await AssertRefusedAsync(await SaveAsync(clubId, id, new([], picks)), "shared-name-not-picked");
        }

        Assert.Null((await PastResultsAsync(clubId)).Saved);
        Assert.Equal(HttpStatusCode.NoContent, (await SaveAsync(clubId, id, new([], [new("sam lee", sam.PlayerId)]))).StatusCode);

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        var ratings = await WorkedOutAsync(manager, clubId, GameKind.Singles);
        Assert.Equal((1_662, 1_500, 1_362), (ratings[sam.PlayerId], ratings[otherSam.PlayerId], ratings[dee.PlayerId]));
        var saved = (await PastResultsAsync(clubId)).Saved!;
        Assert.Equal((4, 4), (saved.Names, saved.Matched));
        Assert.Empty(saved.SharedNames);
    }

    [Fact]
    public async Task A_save_with_a_Level_out_of_range_or_a_blank_name_is_refused_and_nothing_is_saved()
    {
        var (clubId, _) = await ClubAsync();
        var id = await PreviewAsync(clubId, SinglesOnly([InWords(Today), "Nell Oak", "Stranger Danger", 6, 0]));
        SavePastResultsRequest[] refused =
        [
            new([new("Nell Oak", Player.MaxLevel + 1)], []),
            new([new("Nell Oak", Player.MinLevel - 1)], []),
            new([new(" ", 3)], []),
            new([null!], []),
            new([], [null!]),
        ];

        foreach (var choices in refused)
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await SaveExactlyAsync(clubId, id, choices)).StatusCode);
        }

        Assert.Null((await PastResultsAsync(clubId)).Saved);
    }

    [Fact]
    public async Task Past_results_and_the_Clubs_own_Games_on_one_date_are_weighed_together()
    {
        var (clubId, manager) = await ClubAsync();
        var pat = await MemberAsync(manager, clubId, "Pat Ash");
        var quin = await MemberAsync(manager, clubId, "Quin Birch");
        var playedOn = Today.AddDays(-6);
        // On one date Pat beats Quin 6–4 6–4 in a League Game, and someone the Club doesn't know 6–0 in a past result.
        var gameId = await LeagueGameAsync(manager, clubId, pat, quin);
        (await pat.Client.PostAsJsonAsync($"/games/{gameId}/players/{pat.PlayerId}/score", new { playedOn = Iso(playedOn), sets = Sets((6, 4), (6, 4)) }))
            .EnsureSuccessStatusCode();
        await SavedAsync(clubId, SinglesOnly([InWords(playedOn), "Pat Ash", "Stranger Danger", 6, 0]));

        Assert.Equal(JobRunner.Succeeded, await WorkOutRatingsAsync());

        // Pat has two wins from 1,500. Quin lost to that 1,500, not to a Pat the past result had already moved.
        var ratings = await WorkedOutAsync(manager, clubId, GameKind.Singles);
        Assert.Equal((1_747, 1_338), (ratings[pat.PlayerId], ratings[quin.PlayerId]));
    }
}
