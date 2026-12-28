# Pone el icono de Nuestro PDF a los archivos .pdf en Windows.
# Chrome registra la aplicación sin icono para los archivos y salen en blanco.
# Solo cambia el registro de este usuario; -Quitar lo deja como estaba.
[CmdletBinding(SupportsShouldProcess)]
param([switch]$Quitar)
$ErrorActionPreference = 'Stop'

$carpeta = Join-Path $env:LOCALAPPDATA 'NuestroPDF'
$icono = Join-Path $carpeta 'nuestro-pdf-archivo.ico'

# Chrome y Edge usan un nombre distinto en cada equipo: se busca por aplicación.
$tipos = @(Get-ChildItem 'HKCU:\Software\Classes' | Where-Object {
    $_.PSChildName -match '^(Chrome|MSEdge)\.\d+$' -and
    $_.GetValue('FileExtensions') -match '\.pdf' -and
    (Get-ItemProperty "$($_.PSPath)\Application" -ErrorAction SilentlyContinue).ApplicationName -like 'Nuestro PDF*'
  })
if ($tipos.Count -eq 0) {
  Write-Host 'No encontré Nuestro PDF instalada. Instálala desde Chrome o Edge y vuelve a intentarlo.'
  exit 1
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
  Write-Host 'Listo. Si el icono no cambia enseguida, cierra sesión y vuelve a entrar.'
}
