# Máy chủ web cục bộ để chạy bài thuyết trình (video YouTube cần trang được mở qua http://).
# Chỉ lắng nghe trên localhost, chỉ phục vụ file trong thư mục này.
param([int]$Port = 8123, [switch]$NoBrowser)

$root = (Resolve-Path $PSScriptRoot).Path
$listener = $null
$prefix = $null
foreach ($p in @($Port, 8765, 9090, 5500, 8000, 18080) | Select-Object -Unique) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $prefix = "http://localhost:$p/"; break }
  catch { Write-Host "Cổng $p đang bận, thử cổng khác..." -ForegroundColor Yellow; $l.Close() }
}
if (-not $listener) {
  Write-Host "Không mở được cổng nào. Hãy đóng các cửa sổ thuyết trình cũ rồi chạy lại." -ForegroundColor Red
  exit 1
}

$types = @{
  '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='application/javascript; charset=utf-8'
  '.json'='application/json'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.svg'='image/svg+xml'
  '.woff'='font/woff'; '.woff2'='font/woff2'; '.ttf'='font/ttf'; '.map'='application/json'; '.ico'='image/x-icon'
}

Write-Host "Bài thuyết trình đang chạy tại $prefix" -ForegroundColor Green
Write-Host "Giữ cửa sổ này mở trong lúc thuyết trình. Đóng cửa sổ (hoặc Ctrl+C) để dừng."
if (-not $NoBrowser) { Start-Process $prefix }

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $rel = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $full -PathType Leaf)) {
      $res.StatusCode = 404
    } else {
      $ext = [System.IO.Path]::GetExtension($full).ToLower()
      $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    }
  } catch {
    $res.StatusCode = 500
  } finally {
    $res.OutputStream.Close()
  }
}
