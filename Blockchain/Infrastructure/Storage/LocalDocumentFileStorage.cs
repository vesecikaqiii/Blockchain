using Blockchain.Application.Abstractions;
using Blockchain.Configuration;
using Microsoft.Extensions.Options;

namespace Blockchain.Infrastructure.Storage;

public class LocalDocumentFileStorage : IDocumentFileStorage
{
    private readonly FileStorageOptions _options;
    private readonly string _rootPath;

    public LocalDocumentFileStorage(IOptions<FileStorageOptions> options, IHostEnvironment environment)
    {
        _options = options.Value;

        var configuredPath = string.IsNullOrWhiteSpace(_options.RootPath) ? "App_Data/files" : _options.RootPath;
        _rootPath = Path.IsPathRooted(configuredPath)
            ? configuredPath
            : Path.GetFullPath(Path.Combine(environment.ContentRootPath, configuredPath));

        Directory.CreateDirectory(_rootPath);
    }

    public void ValidateFile(string originalFileName, long fileSizeBytes)
    {
        if (string.IsNullOrWhiteSpace(originalFileName))
        {
            throw new InvalidOperationException("File name is required.");
        }

        if (fileSizeBytes <= 0)
        {
            throw new InvalidOperationException("File content is empty.");
        }

        if (fileSizeBytes > _options.MaxFileSizeBytes)
        {
            throw new InvalidOperationException($"File exceeds the maximum allowed size of {_options.MaxFileSizeBytes} bytes.");
        }

        var extension = Path.GetExtension(originalFileName).ToLowerInvariant();
        if (!_options.AllowedExtensions.Contains(extension, StringComparer.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException($"File extension '{extension}' is not allowed.");
        }
    }

    public async Task<string> SaveAsync(Stream content, string originalFileName, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);
        ValidateFile(originalFileName, content.CanSeek ? content.Length : _options.MaxFileSizeBytes);

        var extension = Path.GetExtension(originalFileName).ToLowerInvariant();
        var storageReference = $"{Guid.NewGuid():N}{extension}";
        var fullPath = ResolveFullPath(storageReference);

        if (content.CanSeek)
        {
            content.Position = 0;
        }

        await using var fileStream = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(fileStream, cancellationToken);

        return storageReference;
    }

    public Task<Stream> OpenReadAsync(string storageReference, CancellationToken cancellationToken = default)
    {
        var fullPath = ResolveFullPath(storageReference);

        if (!File.Exists(fullPath))
        {
            throw new FileNotFoundException("Stored document file was not found.");
        }

        Stream stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read);
        return Task.FromResult(stream);
    }

    private string ResolveFullPath(string storageReference)
    {
        if (string.IsNullOrWhiteSpace(storageReference))
        {
            throw new InvalidOperationException("Storage reference is required.");
        }

        var fileName = Path.GetFileName(storageReference);
        var fullPath = Path.GetFullPath(Path.Combine(_rootPath, fileName));

        if (!fullPath.StartsWith(_rootPath, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid storage reference.");
        }

        return fullPath;
    }
}
