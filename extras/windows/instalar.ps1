# Instala Nuestro PDF en Windows y pone su icono a los archivos .pdf.
# La página no puede hacerlo sola: Chrome registra las aplicaciones web sin icono
# para los archivos y salen en blanco. Solo cambia el registro de este usuario.
#   -Quitar   deja el icono de los archivos como lo pone Chrome.
#   -WhatIf   muestra lo que haría, sin cambiar nada.
[CmdletBinding(SupportsShouldProcess)]
param([switch]$Quitar)
$ErrorActionPreference = 'Stop'

$pagina = 'https://nuestro-pdf.pages.dev/es/'
$carpeta = Join-Path $env:LOCALAPPDATA 'NuestroPDF'
$icono = Join-Path $carpeta 'nuestro-pdf-archivo.ico'

# Chrome y Edge usan un nombre distinto en cada equipo: se busca por aplicación.
function Get-TipoPdf {
  Get-ChildItem 'HKCU:\Software\Classes' | Where-Object {
    $_.PSChildName -match '^(Chrome|MSEdge)\.\d+$' -and
    $_.GetValue('FileExtensions') -match '\.pdf' -and
    (Get-ItemProperty "$($_.PSPath)\Application" -ErrorAction SilentlyContinue).ApplicationName -like 'Nuestro PDF*'
  }
}

function Get-Navegador {
  foreach ($programa in 'chrome.exe', 'msedge.exe') {
    foreach ($raiz in 'HKCU:', 'HKLM:') {
      $clave = "$raiz\Software\Microsoft\Windows\CurrentVersion\App Paths\$programa"
      if (Test-Path $clave) {
        $ruta = (Get-Item $clave).GetValue('')
        if ($ruta -and (Test-Path $ruta.Trim('"'))) { return $ruta.Trim('"') }
      }
    }
  }
}

$tipos = @(Get-TipoPdf)
if ($tipos.Count -eq 0 -and -not $Quitar) {
  $navegador = Get-Navegador
  if (-not $navegador) {
    Write-Host 'Hace falta Google Chrome o Microsoft Edge.'
    exit 1
  }
  if (-not $PSCmdlet.ShouldProcess($pagina, 'Abrir la página y esperar la instalación')) { exit 0 }
  Start-Process $navegador $pagina
  Write-Host ''
  Write-Host 'En la ventana que se abrió, pulsa el icono de instalar, a la derecha de la'
  Write-Host 'barra de direcciones, y luego Instalar. Esta ventana sigue sola.'
  $limite = (Get-Date).AddMinutes(10)
  while ($tipos.Count -eq 0 -and (Get-Date) -lt $limite) {
    Start-Sleep -Seconds 2
    $tipos = @(Get-TipoPdf)
  }
  if ($tipos.Count -eq 0) {
    Write-Host 'No alcanzó a instalarse. Vuelve a abrir este archivo para intentarlo otra vez.'
    exit 1
  }
  # El navegador termina de registrar la aplicación unos segundos después.
  Start-Sleep -Seconds 5
}

if (-not $Quitar -and $PSCmdlet.ShouldProcess($icono, 'Copiar el icono')) {
  New-Item -ItemType Directory -Force $carpeta | Out-Null
  Copy-Item (Join-Path $PSScriptRoot 'nuestro-pdf-archivo.ico') $icono -Force
}
$valor = if ($Quitar) { ',0' } else { "$icono,0" }
foreach ($tipo in $tipos) {
  if ($PSCmdlet.ShouldProcess("$($tipo.PSChildName)\DefaultIcon", "Poner $valor")) {
    Set-Item "$($tipo.PSPath)\DefaultIcon" -Value $valor
  }
}

# Avisa al Explorador para que vuelva a dibujar los iconos.
if ($PSCmdlet.ShouldProcess('Explorador de archivos', 'Actualizar los iconos')) {
  $shell = Add-Type -Name Shell -Namespace NuestroPdf -PassThru -MemberDefinition @'
[DllImport("shell32.dll")]
public static extern void SHChangeNotify(int evento, uint opciones, IntPtr a, IntPtr b);
'@
  $shell::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
  Write-Host ''
  Write-Host 'Listo.'
  if (-not $Quitar) {
    Write-Host 'Para abrir los PDF con doble clic: clic derecho en un PDF, Abrir con,'
    Write-Host 'Elegir otra aplicación, Nuestro PDF, Siempre.'
  }
}
