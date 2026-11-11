using System.Security.Claims;

namespace Blockchain.Api.Extensions;

public static class ClaimsPrincipalExtensions
{
    public const string WalletAddressClaimType = "wallet_address";

    public static string GetUserId(this ClaimsPrincipal principal)
    {
        return principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new UnauthorizedAccessException("Authenticated user id is missing.");
    }

    public static string GetWalletAddress(this ClaimsPrincipal principal)
    {
        return principal.FindFirstValue(WalletAddressClaimType)
            ?? throw new UnauthorizedAccessException("Authenticated wallet address is missing.");
    }
}
