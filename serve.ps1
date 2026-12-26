param(
    [int]$Port = 8088
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/manifest+json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add("http://+:$Port/")
try {
    $Listener.Start()
} catch {
    $Listener = New-Object System.Net.HttpListener
    $Listener.Prefixes.Add("http://localhost:$Port/")
    $Listener.Start()
}

$LocalIPs = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
    Select-Object -ExpandProperty IPAddress

Write-Host "ThumbBeat 서버 실행 중 (종료: Ctrl+C)" -ForegroundColor Cyan
Write-Host "PC 접속: http://localhost:$Port/"
foreach ($ip in $LocalIPs) {
    Write-Host "스마트폰 접속 (같은 Wi-Fi): http://$($ip):$Port/" -ForegroundColor Green
}

try {
    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        $RelPath = $Context.Request.Url.LocalPath.TrimStart('/')
        if ([string]::IsNullOrEmpty($RelPath)) { $RelPath = 'index.html' }
        $FullPath = Join-Path $Root ($RelPath -replace '/', '\')

        if ((Test-Path $FullPath) -and -not (Get-Item $FullPath).PSIsContainer) {
            $Ext = [System.IO.Path]::GetExtension($FullPath).ToLower()
            $Context.Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { 'application/octet-stream' }
            $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
            $Context.Response.ContentLength64 = $Bytes.Length
            $Context.Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
        } else {
            $Context.Response.StatusCode = 404
        }
        $Context.Response.Close()
    }
} finally {
    $Listener.Stop()
}
