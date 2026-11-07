namespace Blockchain.Application.Abstractions;

public interface IDocumentFileStorage
{
    Task<string> SaveAsync(Stream content, string originalFileName, CancellationToken cancellationToken = default);

    Task<Stream> OpenReadAsync(string storageReference, CancellationToken cancellationToken = default);

    void ValidateFile(string originalFileName, long fileSizeBytes);
}
