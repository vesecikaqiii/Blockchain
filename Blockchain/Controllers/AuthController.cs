using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Blockchain.Api.Extensions;
using Blockchain.Configuration;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Blockchain.Controllers;

public class TokenRequestDto
{
    [Required]
    [StringLength(128, MinimumLength = 1)]
    public string UserId { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^0x[a-fA-F0-9]{40}$", ErrorMessage = "WalletAddress must be a valid Ethereum address.")]
    public string WalletAddress { get; set; } = string.Empty;
}

[ApiController]
[AllowAnonymous]
[Route("api/auth")]
public class AuthController(IOptions<JwtOptions> jwtOptions, IHostEnvironment environment) : ControllerBase
{
    /// <summary>
    /// Development-only token issuance endpoint. In production this must be replaced by a wallet
    /// signature challenge flow (sign-in with Ethereum), because a wallet address alone is not proof of ownership.
    /// </summary>
    [HttpPost("token")]
    public ActionResult<object> IssueToken([FromBody] TokenRequestDto request)
    {
        if (!environment.IsDevelopment())
        {
            return Forbid();
        }

        var options = jwtOptions.Value;
        if (string.IsNullOrWhiteSpace(options.SigningKey) || options.SigningKey.Length < 32)
        {
            return BadRequest("JWT signing key is not configured securely.");
        }

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.SigningKey)),
            SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, request.UserId),
            new(ClaimsPrincipalExtensions.WalletAddressClaimType, request.WalletAddress.ToLowerInvariant())
        };

        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(options.ExpiryMinutes),
            signingCredentials: credentials);

        return Ok(new
        {
            accessToken = new JwtSecurityTokenHandler().WriteToken(token),
            expiresInMinutes = options.ExpiryMinutes
        });
    }
}
