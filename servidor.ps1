param([int]$Puerto = 8080)

# Servidor web local de Imperio Barber Estudio (sin dependencias, PowerShell 5.1+).
# Sirve el admin (/), la pagina de reservas (/reservar) y la API de reservas en la red local.
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$DataDir = Join-Path $Root 'datos'
$DatosFile = Join-Path $DataDir 'datos.json'
$ReservasFile = Join-Path $DataDir 'reservas.json'
$EjemploFile = Join-Path $DataDir 'datos-ejemplo.json'
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-JsonFile([string]$Path, $Fallback) {
  if (-not (Test-Path $Path)) { return $Fallback }
  try {
    $t = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    if ([string]::IsNullOrWhiteSpace($t)) { return $Fallback }
    return ($t | ConvertFrom-Json)
  } catch { return $Fallback }
}
function Write-JsonFile([string]$Path, $Value) {
  $json = ($Value | ConvertTo-Json -Depth 25 -Compress)
  [System.IO.File]::WriteAllText($Path, $json, $Utf8)
}
function Arr($v) { if ($null -eq $v) { return @() } ; return @($v) }
function Normalizar-Datos($o) {
  return [ordered]@{
    Configuracion = @(Arr $o.Configuracion)
    Barbero       = @(Arr $o.Barbero)
    Servicio      = @(Arr $o.Servicio)
    Cliente       = @(Arr $o.Cliente)
    Turno         = @(Arr $o.Turno)
  }
}
function Mins([string]$t) {
  $p = ([string]$t).Split(':')
  $hh = 0; $mm = 0
  [void][int]::TryParse($p[0], [ref]$hh)
  if ($p.Length -gt 1) { [void][int]::TryParse($p[1], [ref]$mm) }
  return ($hh * 60 + $mm)
}
function Hhmm([int]$m) {
  return ('{0:D2}:{1:D2}' -f ([int][math]::Floor(($m % 1440) / 60)), ($m % 60))
}
function Get-Config($d) {
  $c = Arr $d.Configuracion
  if ($c.Count -gt 0) { return $c[0] }
  return [pscustomobject]@{ nombre_local = 'Imperio Barber Estudio'; apertura = '09:00'; cierre = '21:00'; intervalo_min = 30 }
}
function Test-Overlap($turnos, $reservas, [string]$hora, [int]$dur, [string]$barberoId, [string]$fecha, [string]$excluirId) {
  $a = Mins $hora
  $b = $a + $dur
  foreach ($t in (Arr $turnos)) {
    if ($t.id -eq $excluirId) { continue }
    if ($t.fecha -ne $fecha) { continue }
    if ($t.estado -eq 'Cancelado / No asistió') { continue }
    if ($barberoId -and $t.barbero_id -and $t.barbero_id -ne $barberoId) { continue }
    $s = Mins $t.hora_fijada
    $durT = if ($t.duracion_min) { [int]$t.duracion_min } else { 30 }
    $e = $s + $durT
    if ($a -lt $e -and $s -lt $b) { return $true }
  }
  foreach ($r in (Arr $reservas)) {
    if ($r.id -eq $excluirId) { continue }
    if ($r.fecha -ne $fecha) { continue }
    if ($r.estado -ne 'Pendiente' -and $r.estado -ne 'Aprobada') { continue }
    if ($barberoId -and $r.barbero_id -and $r.barbero_id -ne $barberoId) { continue }
    $s = Mins $r.hora_fijada
    $durR = if ($r.duracion_min) { [int]$r.duracion_min } else { 30 }
    $e = $s + $durR
    if ($a -lt $e -and $s -lt $b) { return $true }
  }
  return $false
}
function Get-Slots($d, $reservas, [string]$fecha, [string]$barberoId, [int]$dur) {
  $c = Get-Config $d
  $a = Mins $c.apertura
  $b = Mins $c.cierre
  $step = [int]$c.intervalo_min
  if ($step -lt 15) { $step = 30 }
  $out = @()
  for ($m = $a; $m + $step -le $b; $m += $step) {
    $hora = Hhmm $m
    $libre = -not (Test-Overlap $d.Turno $reservas $hora $dur $barberoId $fecha '')
    $out += [ordered]@{ hora = $hora; libre = $libre }
  }
  return $out
}
function Get-Mime([string]$ext) {
  switch ($ext.ToLowerInvariant()) {
    '.html' { return 'text/html; charset=utf-8' }
    '.css'  { return 'text/css; charset=utf-8' }
    '.js'   { return 'application/javascript; charset=utf-8' }
    '.json' { return 'application/json; charset=utf-8' }
    '.png'  { return 'image/png' }
    '.jpg'  { return 'image/jpeg' }
    '.svg'  { return 'image/svg+xml' }
    '.woff2'{ return 'font/woff2' }
    '.ico'  { return 'image/x-icon' }
    default { return 'application/octet-stream' }
  }
}
function Send-Response($stream, [int]$status, [string]$contentType, [byte[]]$bytes) {
  $reason = switch ($status) { 200 { 'OK' } 201 { 'Created' } 400 { 'Bad Request' } 404 { 'Not Found' } 405 { 'Method Not Allowed' } 500 { 'Internal Server Error' } default { 'OK' } }
  $head = "HTTP/1.1 $status $reason`r`n" +
          "Content-Type: $contentType`r`n" +
          "Content-Length: $($bytes.Length)`r`n" +
          "Access-Control-Allow-Origin: *`r`n" +
          "Access-Control-Allow-Methods: GET, POST, PUT, PATCH, OPTIONS`r`n" +
          "Access-Control-Allow-Headers: Content-Type`r`n" +
          "Cache-Control: no-store`r`n" +
          "Connection: close`r`n`r`n"
  $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($headerBytes, 0, $headerBytes.Length)
  if ($bytes.Length -gt 0) { $stream.Write($bytes, 0, $bytes.Length) }
  $stream.Flush()
}
function Send-Json($stream, [int]$status, $obj) {
  $text = ($obj | ConvertTo-Json -Depth 25 -Compress)
  Send-Response $stream $status 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($text))
}
function Send-Text($stream, [int]$status, [string]$text, [string]$ct) {
  Send-Response $stream $status $ct ([System.Text.Encoding]::UTF8.GetBytes($text))
}
function New-Id([string]$prefix) {
  return $prefix + '-' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds().ToString([Globalization.CultureInfo]::InvariantCulture) + '-' + ([Guid]::NewGuid().ToString('N').Substring(0, 4))
}

# Inicializar archivos de datos
if (-not (Test-Path $DatosFile)) {
  $seed = Read-JsonFile $EjemploFile $null
  if ($null -eq $seed) { $seed = [ordered]@{ Configuracion = @(); Barbero = @(); Servicio = @(); Cliente = @(); Turno = @() } }
  Write-JsonFile $DatosFile (Normalizar-Datos $seed)
}
if (-not (Test-Path $ReservasFile)) { Write-JsonFile $ReservasFile @() }

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Puerto)
$listener.Start()

$ips = @()
try {
  $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -ExpandProperty IPAddress)
} catch {
  $ips = @([System.Net.Dns]::GetHostAddresses($env:COMPUTERNAME) | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.ToString() })
}

Write-Host ''
Write-Host '=== Imperio Barber Estudio — Servidor local ===' -ForegroundColor Yellow
Write-Host "Admin:      http://localhost:$Puerto/" -ForegroundColor Cyan
Write-Host "Reservas:   http://localhost:$Puerto/reservar" -ForegroundColor Cyan
foreach ($ip in $ips) { Write-Host "En celulares (misma Wi-Fi): http://$ip`:$Puerto/reservar" -ForegroundColor Green }
Write-Host 'Presioná Ctrl+C para detener.' -ForegroundColor DarkGray
Write-Host ''

while ($true) {
  $client = $null
  try {
    $client = $listener.AcceptTcpClient()
    $client.ReceiveTimeout = 8000
    $client.SendTimeout = 8000
    $stream = $client.GetStream()

    # Leer cabeceras
    $buf = New-Object byte[] 4096
    $mem = New-Object System.IO.MemoryStream
    $headerEnd = -1
    while ($headerEnd -lt 0) {
      $n = $stream.Read($buf, 0, $buf.Length)
      if ($n -le 0) { break }
      $mem.Write($buf, 0, $n)
      $bytes = $mem.ToArray()
      $text = [System.Text.Encoding]::ASCII.GetString($bytes)
      $headerEnd = $text.IndexOf("`r`n`r`n")
    }
    if ($headerEnd -lt 0) { $client.Close(); continue }

    $raw = [System.Text.Encoding]::ASCII.GetString($mem.ToArray())
    $head = $raw.Substring(0, $headerEnd)
    $rest = $mem.ToArray()
    $bodyStart = $headerEnd + 4
    $bodyBytes = @()
    if ($rest.Length -gt $bodyStart) { $bodyBytes = $rest[$bodyStart..($rest.Length - 1)] }
    $lines = $head.Split("`r`n")
    $parts = $lines[0].Split(' ')
    $method = $parts[0].ToUpperInvariant()
    $target = $parts[1]
    $qIndex = $target.IndexOf('?')
    $path = if ($qIndex -ge 0) { $target.Substring(0, $qIndex) } else { $target }
    $query = if ($qIndex -ge 0) { $target.Substring($qIndex + 1) } else { '' }
    $qs = @{}
    foreach ($kv in $query.Split('&')) {
      if ($kv -eq '') { continue }
      $pair = $kv.Split('=', 2)
      $qs[[System.Uri]::UnescapeDataString($pair[0])] = if ($pair.Length -gt 1) { [System.Uri]::UnescapeDataString($pair[1]) } else { '' }
    }
    $contentLength = 0
    foreach ($ln in $lines) {
      if ($ln -match '(?i)^Content-Length:\s*(\d+)') { $contentLength = [int]$Matches[1] }
    }
    while ($bodyBytes.Count -lt $contentLength) {
      $n = $stream.Read($buf, 0, [Math]::Min($buf.Length, $contentLength - $bodyBytes.Count))
      if ($n -le 0) { break }
      $bodyBytes += $buf[0..($n - 1)]
    }
    $bodyText = if ($contentLength -gt 0) { [System.Text.Encoding]::UTF8.GetString([byte[]]$bodyBytes) } else { '' }

    if ($method -eq 'OPTIONS') { Send-Response $stream 200 'text/plain' ([byte[]]@()); $client.Close(); continue }

    # ---------- API ----------
    if ($path -like '/api/*') {
      $d = Normalizar-Datos (Read-JsonFile $DatosFile $null)
      $reservas = @(Arr (Read-JsonFile $ReservasFile @()))

      if ($path -eq '/api/estado' -and $method -eq 'GET') {
        $fecha = if ($qs.ContainsKey('fecha') -and $qs['fecha']) { $qs['fecha'] } else { (Get-Date).ToString('yyyy-MM-dd') }
        $barberoId = if ($qs.ContainsKey('barbero')) { $qs['barbero'] } else { '' }
        $srvId = if ($qs.ContainsKey('servicio')) { $qs['servicio'] } else { '' }
        $serviciosActivos = @(Arr $d.Servicio | Where-Object { $_.activo -ne $false })
        $srv = $serviciosActivos | Where-Object { $_.id -eq $srvId } | Select-Object -First 1
        $dur = if ($srv) { [int]($srv.duracion_min) } else { 30 }
        $barberosActivos = @(Arr $d.Barbero | Where-Object { $_.activo -ne $false } | ForEach-Object {
          [ordered]@{ id = $_.id; nombre = $_.nombre; color_identificador = $_.color_identificador }
        })
        $turnosMin = @(Arr $d.Turno | ForEach-Object {
          [ordered]@{ id = $_.id; barbero_id = $_.barbero_id; fecha = $_.fecha; hora_fijada = $_.hora_fijada; duracion_min = $_.duracion_min; estado = $_.estado }
        })
        $reservasMin = @($reservas | Where-Object { $_.estado -eq 'Pendiente' -or $_.estado -eq 'Aprobada' } | ForEach-Object {
          [ordered]@{ id = $_.id; barbero_id = $_.barbero_id; fecha = $_.fecha; hora_fijada = $_.hora_fijada; duracion_min = $_.duracion_min; estado = $_.estado }
        })
        Send-Json $stream 200 ([ordered]@{
          ok = $true
          config = (Get-Config $d)
          barberos = $barberosActivos
          servicios = $serviciosActivos
          turnos = $turnosMin
          reservas = $reservasMin
          slots = @(Get-Slots $d $reservas $fecha $barberoId $dur)
        })
        $client.Close(); continue
      }

      if ($path -eq '/api/datos' -and $method -eq 'GET') {
        Send-Json $stream 200 ([ordered]@{ ok = $true; db = $d; reservas = $reservas })
        $client.Close(); continue
      }
      if ($path -eq '/api/datos' -and $method -eq 'PUT') {
        try {
          $o = $bodyText | ConvertFrom-Json
          Write-JsonFile $DatosFile (Normalizar-Datos $o)
          Send-Json $stream 200 @{ ok = $true }
        } catch { Send-Json $stream 400 @{ ok = $false; error = $_.Exception.Message } }
        $client.Close(); continue
      }
      if ($path -eq '/api/reservas' -and $method -eq 'GET') {
        Send-Json $stream 200 @{ ok = $true; reservas = $reservas }
        $client.Close(); continue
      }
      if ($path -eq '/api/reservas' -and $method -eq 'POST') {
        try {
          $o = $bodyText | ConvertFrom-Json
          $nombre = ([string]$o.nombre).Trim()
          $wa = ([string]$o.whatsapp -replace '\D', '')
          $fecha = [string]$o.fecha
          $hora = [string]$o.hora_fijada
          $barberoId = [string]$o.barbero_id
          $srvNombre = [string]$o.servicio_nombre
          $srv = Arr $d.Servicio | Where-Object { $_.nombre -eq $srvNombre -and $_.activo -ne $false } | Select-Object -First 1
          if ($nombre.Length -lt 2) { throw 'Falta el nombre.' }
          if ($wa.Length -lt 8 -or $wa.Length -gt 15) { throw 'Número de WhatsApp inválido.' }
          if (-not $srv) { throw 'Servicio no disponible.' }
          if ($fecha -lt (Get-Date).ToString('yyyy-MM-dd')) { throw 'La fecha no puede ser anterior a hoy.' }
          if ($hora -notmatch '^\d{2}:\d{2}$') { throw 'Horario inválido.' }
          $dur = [int]($o.duracion_min)
          if ($dur -lt 15) { $dur = [int]($srv.duracion_min) }
          $c = Get-Config $d
          if ((Mins $hora) -lt (Mins $c.apertura) -or (Mins $hora) + $dur -gt (Mins $c.cierre)) { throw 'El horario está fuera del horario de apertura.' }
          if (Test-Overlap $d.Turno $reservas $hora $dur $barberoId $fecha '') { throw 'Ese horario ya no está disponible.' }

          $reserva = [ordered]@{
            id = if ($o.id) { [string]$o.id } else { New-Id 'res' }
            nombre = $nombre
            whatsapp = $wa
            nota = [string]$o.nota
            servicio_nombre = $srv.nombre
            precio = if ($srv.es_oferta -and $srv.precio_oferta) { [int]$srv.precio_oferta } else { [int]$srv.precio }
            duracion_min = $dur
            barbero_id = $barberoId
            barbero_nombre = if ($barberoId) { ([string](Arr $d.Barbero | Where-Object { $_.id -eq $barberoId } | Select-Object -First 1).nombre) } else { 'Sin preferencia' }
            fecha = $fecha
            hora_fijada = $hora
            estado = 'Pendiente'
            creado = (Get-Date).ToUniversalTime().ToString('o')
          }
          $reservas += $reserva
          Write-JsonFile $ReservasFile @($reservas)
          Send-Json $stream 201 @{ ok = $true; reserva = $reserva }
        } catch { Send-Json $stream 400 @{ ok = $false; error = $_.Exception.Message } }
        $client.Close(); continue
      }

      if ($path -like '/api/reservas/*' -and $method -eq 'PATCH') {
        $id = $path.Substring('/api/reservas/'.Length)
        try {
          $o = $bodyText | ConvertFrom-Json
          $idx = -1
          for ($i = 0; $i -lt $reservas.Count; $i++) { if ($reservas[$i].id -eq $id) { $idx = $i; break } }
          if ($idx -lt 0) { throw 'Reserva no encontrada.' }
          $estado = [string]$o.estado
          if ($estado -ne 'Aprobada' -and $estado -ne 'Rechazada') { throw 'Estado inválido.' }
          $r = $reservas[$idx]

          if ($estado -eq 'Aprobada' -and $r.estado -ne 'Aprobada') {
            $turnos = @(Arr $d.Turno)
            $yaCreado = $turnos | Where-Object { $_._reserva_id -eq $id } | Select-Object -First 1
            if (-not $yaCreado) {
              $barberoId = [string]$r.barbero_id
              if (-not $barberoId) {
                $libre = Arr $d.Barbero | Where-Object { $_.activo -ne $false -and -not (Test-Overlap $turnos $reservas $r.hora_fijada ([int]$r.duracion_min) $_.id $r.fecha '') } | Select-Object -First 1
                if ($libre) { $barberoId = $libre.id }
              }
              $clientes = @(Arr $d.Cliente)
              $cli = $clientes | Where-Object { (($_.telefono -replace '\D','') -eq $r.whatsapp) -or ($_.nombre -eq $r.nombre) } | Select-Object -First 1
              $nuevoCliente = $false
              if (-not $cli) {
                $cli = [ordered]@{
                  id = New-Id 'cli'
                  nombre = $r.nombre
                  telefono = '+' + $r.whatsapp
                  tipo = 'Habitual'
                  notas = [string]$r.nota
                  fecha_ultimo_corte = ''
                }
                $clientes += $cli
                $nuevoCliente = $true
              }
              $turno = [ordered]@{
                id = New-Id 't'
                barbero_id = $barberoId
                cliente_id = $cli.id
                cliente_nombre = $r.nombre
                cliente_telefono = '+' + $r.whatsapp
                nuevo_cliente = $nuevoCliente
                servicio_nombre = $r.servicio_nombre
                fecha = $r.fecha
                hora_fijada = $r.hora_fijada
                duracion_min = [int]$r.duracion_min
                origen = 'Reserva online'
                estado = 'Agendado'
                monto_cobrado = 0
                medio_pago = ''
                _reserva_id = $id
              }
              $turnos += $turno
              $d.Cliente = $clientes
              $d.Turno = $turnos
              Write-JsonFile $DatosFile (Normalizar-Datos $d)
              $r | Add-Member -NotePropertyName turno_id -NotePropertyValue $turno.id -Force
            }
          }
          $r.estado = $estado
          Write-JsonFile $ReservasFile @($reservas)
          Send-Json $stream 200 @{ ok = $true; reserva = $r }
        } catch { Send-Json $stream 400 @{ ok = $false; error = $_.Exception.Message } }
        $client.Close(); continue
      }

      Send-Json $stream 404 @{ ok = $false; error = 'Ruta no encontrada' }
      $client.Close(); continue
    }

    # ---------- Archivos estáticos ----------
    if ($method -ne 'GET' -and $method -ne 'HEAD') { Send-Response $stream 405 'text/plain' ([byte[]]@()); $client.Close(); continue }
    $path = [System.Uri]::UnescapeDataString($path)
    if ($path -eq '/' -or $path -eq '/admin' -or $path -eq '/index.html') { $rel = 'index.html' }
    elseif ($path -eq '/reservar') { $rel = 'reservar.html' }
    else { $rel = $path.TrimStart('/') }
    if ($rel -eq '') { $rel = 'index.html' }
    $full = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))
    $rootPrefix = $Root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    if (-not $full.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $full -PathType Leaf)) {
      Send-Text $stream 404 'No encontrado' 'text/plain; charset=utf-8'
      $client.Close(); continue
    }
    $bytes = [System.IO.File]::ReadAllBytes($full)
    Send-Response $stream 200 (Get-Mime ([System.IO.Path]::GetExtension($full))) $bytes
    $client.Close()
  } catch {
    Write-Host ('Error: ' + $_.Exception.Message) -ForegroundColor Red
    try { if ($client) { $client.Close() } } catch {}
  }
}
