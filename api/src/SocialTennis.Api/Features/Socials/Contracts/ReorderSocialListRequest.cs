using FluentValidation;

namespace SocialTennis.Api.Features.Socials.Contracts;

/// <summary>Every In on the list, top first. If the list has changed since, nothing moves.</summary>
public record ReorderSocialListRequest(IReadOnlyList<Guid> Order)
{
    public sealed class Validator : AbstractValidator<ReorderSocialListRequest>
    {
        public Validator() =>
            RuleFor(request => request.Order)
                .Cascade(CascadeMode.Stop)
                .NotNull()
                .WithMessage("Send the whole list, in its new order.")
                .Must(order => order.Distinct().Count() == order.Count)
                .WithMessage("Each name is on the list once.")
                .OverridePropertyName("order");
    }
}
