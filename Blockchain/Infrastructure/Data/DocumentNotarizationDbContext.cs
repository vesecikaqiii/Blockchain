using Blockchain.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Blockchain.Infrastructure.Data;

public class DocumentNotarizationDbContext(DbContextOptions<DocumentNotarizationDbContext> options) : DbContext(options)
{
    public DbSet<Document> Documents => Set<Document>();

    public DbSet<DocumentVersion> DocumentVersions => Set<DocumentVersion>();

    public DbSet<ApprovalRequest> ApprovalRequests => Set<ApprovalRequest>();

    public DbSet<ApprovalDecision> ApprovalDecisions => Set<ApprovalDecision>();

    public DbSet<BlockchainTransaction> BlockchainTransactions => Set<BlockchainTransaction>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Document>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ExternalDocumentId).IsRequired().HasMaxLength(66);
            entity.Property(x => x.Title).IsRequired().HasMaxLength(256);
            entity.Property(x => x.OwnerId).IsRequired().HasMaxLength(128);
            entity.Property(x => x.OwnerWalletAddress).IsRequired().HasMaxLength(42);
            entity.HasIndex(x => x.ExternalDocumentId).IsUnique();
            entity.HasIndex(x => x.OwnerId);

            entity.HasMany(x => x.Versions)
                .WithOne(x => x.Document)
                .HasForeignKey(x => x.DocumentId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DocumentVersion>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Sha256Hash).IsRequired().HasMaxLength(66);
            entity.Property(x => x.StorageReference).IsRequired().HasMaxLength(512);
            entity.Property(x => x.OriginalFileName).IsRequired().HasMaxLength(256);
            entity.Property(x => x.Status).HasConversion<int>();
            entity.HasIndex(x => new { x.DocumentId, x.VersionNumber }).IsUnique();
            entity.HasIndex(x => x.Sha256Hash);
        });

        modelBuilder.Entity<ApprovalRequest>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.RequestedByUserId).IsRequired().HasMaxLength(128);
            entity.Property(x => x.Status).HasConversion<int>();
            entity.HasIndex(x => new { x.DocumentId, x.VersionNumber });
            entity.HasIndex(x => x.OnChainApprovalId);

            entity.HasOne(x => x.Document)
                .WithMany(x => x.ApprovalRequests)
                .HasForeignKey(x => x.DocumentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.DocumentVersion)
                .WithMany(x => x.ApprovalRequests)
                .HasForeignKey(x => x.DocumentVersionId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasMany(x => x.Decisions)
                .WithOne(x => x.ApprovalRequest)
                .HasForeignKey(x => x.ApprovalRequestId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ApprovalDecision>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ApproverWalletAddress).IsRequired().HasMaxLength(42);
            entity.Property(x => x.Status).HasConversion<int>();
            entity.Property(x => x.TransactionHash).HasMaxLength(66);
            entity.HasIndex(x => new { x.ApprovalRequestId, x.ApproverWalletAddress }).IsUnique();
        });

        modelBuilder.Entity<BlockchainTransaction>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.TransactionHash).IsRequired().HasMaxLength(66);
            entity.Property(x => x.ContractAddress).IsRequired().HasMaxLength(42);
            entity.Property(x => x.Operation).IsRequired().HasMaxLength(64);
            entity.Property(x => x.Status).HasConversion<int>();
            entity.Property(x => x.FailureReason).HasMaxLength(1024);
            entity.HasIndex(x => x.TransactionHash).IsUnique();
        });
    }
}
