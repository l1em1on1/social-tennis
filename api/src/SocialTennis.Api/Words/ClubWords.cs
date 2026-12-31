namespace SocialTennis.Api.Words;

public static class ClubWords
{
    public static MessageWords AskingToJoin(string player, string club) => new(
        $"{player} is asking to join {club}",
        "Someone's asking to join your club",
        ["They can't play there until a manager answers.", "Approve them if you know them, or decline."],
        "See who's asking");

    public static MessageWords LetIn(string player, string club) => new(
        $"{player} is in {club}",
        "You're in a club",
        ["Your request to join has been approved.", "See the leagues and socials you can play in."],
        "See what's on");

    public static MessageWords NotLetIn(string player, string club) => new(
        $"{player} wasn't let into {club}",
        "A club answered your request",
        ["Your request to join wasn't approved.", "Think it's a mix-up? Have a word with whoever runs the club."],
        Link: null);
}
