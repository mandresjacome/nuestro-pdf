@echo off
title Nuestro PDF
set "NUESTRO_PDF=%~f0"
powershell -NoProfile -Command "& ([scriptblock]::Create(([IO.File]::ReadAllText($env:NUESTRO_PDF) -split '(?m)^# PowerShell\r?$')[1])) %*"
pause
exit /b
# PowerShell
# Les pone a los archivos PDF el ícono de Nuestro PDF. La página no puede hacerlo
# sola: el navegador registra las aplicaciones web sin ícono para los archivos y
# salen en blanco. Se usa el que el mismo navegador guarda para la aplicación
# instalada. Solo cambia el registro de este usuario.
#   -Quitar   deja lo que puso el navegador.
#   -WhatIf   muestra lo que haría, sin cambiar nada.
[CmdletBinding(SupportsShouldProcess)]
param([switch]$Quitar)
$ErrorActionPreference = 'Stop'

$pagina = 'https://nuestro-pdf.pages.dev/es/'
$programa = 'Nuestro PDF'

# Chrome y Edge usan un nombre distinto en cada equipo: se busca por aplicación.
$tipos = @(Get-ChildItem 'HKCU:\Software\Classes' | Where-Object {
  $_.PSChildName -match '^(Chrome|MSEdge)\.\d+$' -and
  $_.GetValue('FileExtensions') -match '\.pdf' -and
  (Get-ItemProperty "$($_.PSPath)\Application" -ErrorAction SilentlyContinue).ApplicationName -like "$programa*"
})

Write-Host ''
if ($tipos.Count -eq 0) {
  Write-Host "Todavía no está instalada la aplicación $programa."
  Write-Host 'Instálala desde la página, con Chrome o Edge, y vuelve a abrir este archivo.'
  if ($PSCmdlet.ShouldProcess($pagina, 'Abrir la página')) { Start-Process $pagina }
  return
}

$puestos = 0
foreach ($tipo in $tipos) {
  $orden = (Get-ItemProperty "$($tipo.PSPath)\shell\open\command" -ErrorAction SilentlyContinue).'(default)'
  $icono = if ($orden -match '^"([^"]+)\.exe"') { "$($Matches[1]).ico" }
  if ($Quitar) { $valor = ',0' }
  elseif ($icono -and (Test-Path -LiteralPath $icono)) { $valor = "$icono,0" }
  else {
    Write-Host "No se encontró el ícono de $programa. Ábrela una vez y repite."
    continue
  }
  if ($PSCmdlet.ShouldProcess("$($tipo.PSChildName)\DefaultIcon", "Poner $valor")) {
    New-Item "$($tipo.PSPath)\DefaultIcon" -Value $valor -Force | Out-Null
    $puestos++
  }
}
if ($puestos -eq 0) { return }

# Avisa al Explorador para que vuelva a dibujar los íconos.
$shell = Add-Type -Name Shell -Namespace NuestroPdf -PassThru -MemberDefinition @'
[DllImport("shell32.dll")]
public static extern void SHChangeNotify(int evento, uint opciones, IntPtr a, IntPtr b);
'@
$shell::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
if ($Quitar) {
  Write-Host 'Listo: ícono quitado.'
} else {
  Write-Host 'Listo: ícono puesto.'
  Write-Host 'Sale en los PDF que se abren con Nuestro PDF. Para escogerla: clic derecho en'
  Write-Host 'un PDF, Abrir con, Elegir otra aplicación, Nuestro PDF, Siempre.'
}
