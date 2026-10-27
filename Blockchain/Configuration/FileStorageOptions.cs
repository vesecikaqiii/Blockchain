namespace Blockchain.Configuration;

public class FileStorageOptions
{
    public const string SectionName = "FileStorage";

    public string RootPath { get; set; } = string.Empty;

    public long MaxFileSizeBytes { get; set; } = 10 * 1024 * 1024;

    public List<string> AllowedExtensions { get; set; } = [".pdf", ".doc", ".docx", ".txt"];
}