namespace Blockchain.Application.Abstractions;

public interface IDocumentHashService
{
    Task<string> ComputeSha256Async(Stream content, CancellationToken cancellationToken = default);

    Task<bool> VerifyAsync(Stream content, string expectedHash, CancellationToken cancellationToken = default);
}
