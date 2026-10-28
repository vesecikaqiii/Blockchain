$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http

$api = 'http://localhost:5231'
$work = Join-Path $env:TEMP 'notarization-demo'
New-Item -ItemType Directory -Force -Path $work | Out-Null

$client = New-Object System.Net.Http.HttpClient
$client.Timeout = [TimeSpan]::FromMinutes(5)

function Invoke-Json {
	param([string]$Method, [string]$Url, [string]$Token, $Body)

	$request = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($Method), $Url)
	if ($Token) {
		$request.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $Token)
	}
	if ($null -ne $Body) {
		$json = $Body | ConvertTo-Json -Compress
		$request.Content = New-Object System.Net.Http.StringContent($json, [System.Text.Encoding]::UTF8, 'application/json')
	}

	$response = $client.SendAsync($request).GetAwaiter().GetResult()
	$text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
	if (-not $response.IsSuccessStatusCode) {
		throw "HTTP $([int]$response.StatusCode): $text"
	}
	if ([string]::IsNullOrWhiteSpace($text)) { return $null }
	return $text | ConvertFrom-Json
}

function Invoke-Upload {
	param([string]$Url, [string]$Token, [string]$FilePath, [string]$Title)

	$request = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Post, $Url)
	$request.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $Token)

	$form = New-Object System.Net.Http.MultipartFormDataContent
	if ($Title) {
		$form.Add((New-Object System.Net.Http.StringContent($Title)), 'Title')
	}
	$bytes = [System.IO.File]::ReadAllBytes($FilePath)
	$fileContent = New-Object System.Net.Http.ByteArrayContent(, $bytes)
	$fileContent.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('text/plain')
	$form.Add($fileContent, 'File', [System.IO.Path]::GetFileName($FilePath))
	$request.Content = $form

	$response = $client.SendAsync($request).GetAwaiter().GetResult()
	$text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
	if (-not $response.IsSuccessStatusCode) {
		throw "HTTP $([int]$response.StatusCode): $text"
	}
	return $text | ConvertFrom-Json
}

function Get-Token([string]$userId, [string]$wallet) {
	(Invoke-Json -Method POST -Url "$api/api/auth/token" -Body @{ userId = $userId; walletAddress = $wallet }).accessToken
}

function New-TextFile([string]$name, [string]$content) {
	$path = Join-Path $work $name
	Set-Content -Path $path -Value $content -Encoding utf8
	return $path
}

function Submit-Decision([string]$approvalId, [string]$token, [bool]$approved) {
	Invoke-Json -Method POST -Url "$api/api/approvals/$approvalId/decisions" -Token $token -Body @{
		approved      = $approved
		signedMessage = "approval:$approvalId"
	}
}

$ownerWallet    = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
$approverOne    = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'
$approverTwo    = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC'
$outsiderWallet = '0x90F79bf6EB2c4f870365E785982E1f101E93b906'

$ownerToken = Get-Token 'owner-alice' $ownerWallet

$documents = @(
	@{ Title = 'Service Agreement';        V1 = 'Service Agreement - version 1 content.';   V2 = 'Service Agreement - version 2 revised content.' },
	@{ Title = 'Non-Disclosure Agreement'; V1 = 'NDA - version 1 content.';                 V2 = 'NDA - version 2 revised content.' },
	@{ Title = 'Statement of Work';        V1 = 'Statement of Work - version 1 content.';   V2 = 'Statement of Work - version 2 revised content.' }
)

$created = @()

Write-Host '--- Registering documents ---'
foreach ($doc in $documents) {
	$slug = ($doc.Title -replace '[^A-Za-z0-9]', '-').ToLower()

	$v1Path = New-TextFile "$slug-v1.txt" $doc.V1
	$result = Invoke-Upload -Url "$api/api/documents" -Token $ownerToken -FilePath $v1Path -Title $doc.Title
	Write-Host "$($doc.Title) => $($result.id)"
	Write-Host "   v1 sha256 $($result.versions[0].sha256Hash) status $($result.versions[0].status)"

	$v2Path = New-TextFile "$slug-v2.txt" $doc.V2
	$v2 = Invoke-Upload -Url "$api/api/documents/$($result.id)/versions" -Token $ownerToken -FilePath $v2Path
	Write-Host "   v2 sha256 $($v2.sha256Hash) status $($v2.status)"

	$created += [pscustomobject]@{ Id = $result.id; Title = $doc.Title }
}

Write-Host ''
Write-Host '--- Creating approval requests ---'
$approvers = @{ approverOne = $approverOne; approverTwo = $approverTwo }

$a1 = Invoke-Json -Method POST -Url "$api/api/documents/$($created[0].Id)/versions/1/approvals" -Token $ownerToken -Body $approvers
Write-Host "To be approved : $($a1.id)"
$a2 = Invoke-Json -Method POST -Url "$api/api/documents/$($created[1].Id)/versions/1/approvals" -Token $ownerToken -Body $approvers
Write-Host "To be rejected : $($a2.id)"
$a3 = Invoke-Json -Method POST -Url "$api/api/documents/$($created[2].Id)/versions/1/approvals" -Token $ownerToken -Body $approvers
Write-Host "Stays pending  : $($a3.id)"

$tokenOne = Get-Token 'approver-one' $approverOne
$tokenTwo = Get-Token 'approver-two' $approverTwo

Write-Host ''
Write-Host '--- Submitting decisions ---'
Submit-Decision $a1.id $tokenOne $true | Out-Null
$r1 = Submit-Decision $a1.id $tokenTwo $true
Write-Host "Approval 1 status: $($r1.status) (1 = Approved)"

Submit-Decision $a2.id $tokenOne $true | Out-Null
$r2 = Submit-Decision $a2.id $tokenTwo $false
Write-Host "Approval 2 status: $($r2.status) (2 = Rejected)"

$r3 = Submit-Decision $a3.id $tokenOne $true
Write-Host "Approval 3 status: $($r3.status) (0 = Pending, second approver has not decided)"

Write-Host ''
Write-Host '--- Unauthorized approval attempt ---'
$outsiderToken = Get-Token 'mallory-outsider' $outsiderWallet
try {
	Submit-Decision $a3.id $outsiderToken $true | Out-Null
	Write-Host 'UNEXPECTED: unauthorized decision succeeded.'
} catch {
	Write-Host "Correctly rejected for $outsiderWallet -> $($_.Exception.Message)"
}

Write-Host ''
Write-Host 'Demo data seeded.'
