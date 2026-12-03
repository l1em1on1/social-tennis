namespace SocialTennis.Api.Features.Socials.Contracts;

/// <param name="Id">The guest's id on the week's list, to move or take off.</param>
public record AddGuestToSocialListResponse(Guid Id);
