using System.Text;
using Blockchain.Infrastructure.Hashing;

namespace Blockchain.Tests;

public class Sha256DocumentHashServiceTests
{
    private readonly Sha256DocumentHashService _hashService = new();

    [Fact]
    public async Task ComputeSha256Async_ReturnsDeterministicPrefixedHash()
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes("document-content"));

        var first = await _hashService.ComputeSha256Async(stream);
        var second = await _hashService.ComputeSha256Async(stream);

        Assert.StartsWith("0x", first);
        Assert.Equal(66, first.Length);
        Assert.Equal(first, second);
    }

    [Fact]
    public async Task VerifyAsync_ReturnsTrueForMatchingHash()
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes("contract-v1"));
        var hash = await _hashService.ComputeSha256Async(stream);

        Assert.True(await _hashService.VerifyAsync(stream, hash));
        Assert.True(await _hashService.VerifyAsync(stream, hash[2..]));
    }

    [Fact]
    public async Task VerifyAsync_ReturnsFalseForTamperedContent()
    {
        using var original = new MemoryStream(Encoding.UTF8.GetBytes("contract-v1"));
        var hash = await _hashService.ComputeSha256Async(original);

        using var tampered = new MemoryStream(Encoding.UTF8.GetBytes("contract-v1-modified"));

        Assert.False(await _hashService.VerifyAsync(tampered, hash));
    }
}
