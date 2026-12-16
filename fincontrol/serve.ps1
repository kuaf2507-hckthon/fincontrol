# FINCONTROL — lokal server va fayl bazasi (Node/Python kerak emas, faqat Windows PowerShell).
# Ishga tushirish:  FINCONTROL.bat ni ikki marta bosing
#   yoki:           powershell -ExecutionPolicy Bypass -File serve.ps1 [-Port 8765] [-NoBrowser]
# Ma'lumotlar:      data\fincontrol-data.json  (har saqlashda oldingi nusxa data\fincontrol-data.bak.json ga o'tadi)
param([int]$Port = 8765, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dataDir = Join-Path $root 'data'
$dataFile = Join-Path $dataDir 'fincontrol-data.json'
$bakFile = Join-Path $dataDir 'fincontrol-data.bak.json'
New-Item -ItemType Directory -Force $dataDir | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  Write-Host "Port $Port band. Boshqa port bilan urinib ko'ring:  serve.ps1 -Port 8780" -ForegroundColor Red
  Read-Host "Yopish uchun Enter"; exit 1
}
$url = "http://localhost:$Port/"
Write-Host ""
Write-Host "  FINCONTROL ishga tushdi:  $url" -ForegroundColor Yellow
Write-Host "  Ma'lumotlar fayli:        $dataFile"
Write-Host "  To'xtatish: shu oynani yoping yoki Ctrl+C"
Write-Host ""
if (-not $NoBrowser) { Start-Process $url }

$types = @{ '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.md'='text/markdown; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.woff2'='font/woff2'; '.ico'='image/x-icon' }

function Send($ctx, [int]$code, [byte[]]$bytes, [string]$type) {
  $ctx.Response.StatusCode = $code
  $ctx.Response.Headers.Add('Cache-Control', 'no-store')
  if ($type) { $ctx.Response.ContentType = $type }
  if ($bytes) { $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
  $ctx.Response.Close()
}

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    $method = $ctx.Request.HttpMethod
    if ($path -eq '/api/state') {
      if ($method -eq 'GET') {
        if (Test-Path $dataFile) { Send $ctx 200 ([IO.File]::ReadAllBytes($dataFile)) 'application/json; charset=utf-8' }
        else { Send $ctx 200 $utf8.GetBytes('{"empty":true}') 'application/json; charset=utf-8' }
      } elseif ($method -eq 'PUT') {
        $reader = New-Object IO.StreamReader($ctx.Request.InputStream, $utf8)
        $body = $reader.ReadToEnd(); $reader.Close()
        $null = $body | ConvertFrom-Json   # noto'g'ri JSON bo'lsa xato beradi, fayl buzilmaydi
        $tmp = "$dataFile.tmp"
        [IO.File]::WriteAllText($tmp, $body, $utf8)
        if (Test-Path $dataFile) { Copy-Item $dataFile $bakFile -Force }
        Move-Item $tmp $dataFile -Force
        Send $ctx 200 $utf8.GetBytes('{"ok":true,"savedAt":"' + (Get-Date).ToString('o') + '"}') 'application/json; charset=utf-8'
      } elseif ($method -eq 'DELETE') {
        if (Test-Path $dataFile) { Copy-Item $dataFile $bakFile -Force; Remove-Item $dataFile }
        Send $ctx 200 $utf8.GetBytes('{"ok":true}') 'application/json; charset=utf-8'
      } else { Send $ctx 405 $null $null }
      continue
    }
    $rel = $path.TrimStart('/'); if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($file.StartsWith($root) -and -not $file.StartsWith($dataDir) -and (Test-Path $file -PathType Leaf)) {
      $ext = [IO.Path]::GetExtension($file).ToLower()
      Send $ctx 200 ([IO.File]::ReadAllBytes($file)) $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
    } else { Send $ctx 404 $utf8.GetBytes('Topilmadi') 'text/plain; charset=utf-8' }
  } catch {
    try { Send $ctx 500 $utf8.GetBytes('{"error":"' + ($_.Exception.Message -replace '"', "'") + '"}') 'application/json; charset=utf-8' } catch {}
  }
}
