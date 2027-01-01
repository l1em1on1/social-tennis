using Microsoft.EntityFrameworkCore;
using SocialTennis.Api.Domain;

namespace SocialTennis.Api.Data.Model;

public static class AccountModel
{
    public static void Configure(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(user =>
        {
            user.Property(u => u.Email).HasMaxLength(320);
            user.HasIndex(u => u.Email).IsUnique();
            // In the database, since the API before these columns adds rows without them during a release.
            user.Property(u => u.NotificationGroupsOff).HasDefaultValue(NotificationGroups.None);
            user.Property(u => u.ToldOfOwnChanges).HasDefaultValue(false);
        });

        modelBuilder.Entity<ExternalLogin>(login =>
        {
            login.Property(l => l.Provider).HasMaxLength(100);
            login.Property(l => l.Subject).HasMaxLength(300);
            login.HasIndex(l => new { l.Provider, l.Subject }).IsUnique();
            login.HasOne(l => l.User).WithMany(u => u.ExternalLogins).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MagicLinkToken>(token =>
        {
            token.Property(t => t.TokenHash).HasMaxLength(64);
            token.HasIndex(t => t.TokenHash).IsUnique();
            token.Property(t => t.RequestHash).HasMaxLength(64);
            token.HasIndex(t => t.RequestHash).IsUnique();
            token.Property(t => t.CodeHash).HasMaxLength(64);
            // In the database, since the API before this column adds rows without it during a release.
            token.Property(t => t.CodeTries).HasDefaultValue(0);
            // Same length as User.Email. No foreign key: the User may not exist yet.
            token.Property(t => t.Email).HasMaxLength(320);
            token.Property(t => t.ClientHash).HasMaxLength(64);
            token.HasIndex(t => t.Email);
        });

        modelBuilder.Entity<SessionToken>(token =>
        {
            token.Property(t => t.TokenHash).HasMaxLength(64);
            token.HasIndex(t => t.TokenHash).IsUnique();
            token.HasOne(t => t.User).WithMany().OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Player>(player =>
        {
            player.Property(p => p.Name).HasMaxLength(Player.NameMaxLength);
            // Restrict: a User is deleted only through AccountDeletion, which first makes its Players Former players.
            player.HasOne(p => p.User).WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<DefaultTime>(time =>
        {
            time.HasKey(t => new { t.PlayerId, t.Weekday });
            time.HasOne(t => t.Player).WithMany().HasForeignKey(t => t.PlayerId).OnDelete(DeleteBehavior.Cascade);
            time.ToTable(table => table.HasCheckConstraint("CK_DefaultTimes_Window", Checks.Window));
        });
    }
}
