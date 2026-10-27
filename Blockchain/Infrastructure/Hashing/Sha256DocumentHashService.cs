using System.Security.Cryptography;
using Blockchain.Application.Abstractions;

namespace Blockchain.Infrastructure.Hashing;

public class Sha256DocumentHashService : IDocumentHashService
{
    public async Task<string> ComputeSha256Async(Stream content, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);

        if (content.CanSeek)
        {
            content.Position = 0;
        }

        using var sha256 = SHA256.Create();
        var hash = await sha256.ComputeHashAsync(content, cancellationToken);

        if (content.CanSeek)
        {
            content.Position = 0;
        }

        return $"0x{Convert.ToHexString(hash).ToLowerInvariant()}";
    }

    public async Task<bool> VerifyAsync(Stream content, string expectedHash, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(expectedHash))
        {
            return false;
        }

        var actualHash = await ComputeSha256Async(content, cancellationToken);
        return string.Equals(actualHash, Normalize(expectedHash), StringComparison.OrdinalIgnoreCase);
    }

    private static string Normalize(string hash)
    {
        var trimmed = hash.Trim();
        return trimmed.StartsWith("0x", StringComparison.OrdinalIgnoreCase)
            ? trimmed.ToLowerInvariant()
            : $"0x{trimmed.ToLowerInvariant()}";
    }
}
