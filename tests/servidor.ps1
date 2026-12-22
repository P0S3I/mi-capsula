# Servidor local solo para pruebas: http://localhost:8123/web/
$root = (Resolve-Path "$PSScriptRoot\..").Path
$l = New-Object Net.HttpListener; $l.Prefixes.Add('http://localhost:8123/'); $l.Start(); Write-Host 'listo'
$mime = @{'.html'='text/html; charset=utf-8';'.js'='text/javascript; charset=utf-8';'.css'='text/css; charset=utf-8';'.png'='image/png';'.webmanifest'='application/manifest+json'}
while ($l.IsListening) {
  $c = $l.GetContext(); $p = $c.Request.Url.AbsolutePath; if ($p.EndsWith('/')) { $p += 'index.html' }
  $f = [IO.Path]::GetFullPath((Join-Path $root $p.TrimStart('/')))
  try {
    if ($f.StartsWith($root + '\') -and (Test-Path $f -PathType Leaf)) { $b = [IO.File]::ReadAllBytes($f); $c.Response.ContentType = $mime[[IO.Path]::GetExtension($f)]; $c.Response.Headers.Add('Cache-Control','no-store'); $c.Response.OutputStream.Write($b,0,$b.Length) } else { $c.Response.StatusCode = 404 }
    $c.Response.Close()
  } catch {}
}
