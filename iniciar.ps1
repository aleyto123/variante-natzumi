param(
    [string]$AndroidProjectPath = (Join-Path $PSScriptRoot 'android')
)

$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    docker info --format '{{.ServerVersion}}' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Abre Docker Desktop y espera a que esté listo.' }

    $settings = ''
    if (Test-Path -LiteralPath '.env') {
        $settings = [string](Get-Content -LiteralPath '.env' -Raw)
    }
    foreach ($name in @('POSTGRES_PASSWORD', 'LKM_JWT_SECRET', 'LKM_SEED_OWNER_PASSWORD')) {
        $pattern = '(?m)^' + $name + '=(.*)$'
        $match = [regex]::Match($settings, $pattern)
        $value = $match.Groups[1].Value.Trim().Trim("'", '"')
        if (-not $value -or ($name -eq 'LKM_SEED_OWNER_PASSWORD' -and $value.Length -lt 12)) {
            $bytes = New-Object byte[] 32
            $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
            try { $random.GetBytes($bytes) } finally { $random.Dispose() }
            $secret = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
            if ($match.Success) {
                $settings = [regex]::Replace($settings, $pattern, ($name + '=' + $secret))
            } else {
                if ($settings -and -not $settings.EndsWith("`n")) {
                    $settings += [Environment]::NewLine
                }
                $settings += $name + '=' + $secret + [Environment]::NewLine
            }
        }
    }
    [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot '.env'), $settings)
    New-Item -ItemType Directory -Path 'backend/almacenamiento' -Force | Out-Null

    docker compose up -d --build --wait --wait-timeout 240
    if ($LASTEXITCODE -ne 0) { throw 'No terminaron de arrancar los servicios. Revisa docker compose logs.' }
    $catalog = Invoke-RestMethod -Uri 'http://localhost:3001/api/v1/products?page_size=1' -TimeoutSec 20
    if ($null -eq $catalog.meta.total_items) { throw 'La web no pudo consultar el catálogo de la API.' }

    $node = Get-Command node -ErrorAction SilentlyContinue
    $androidRoot = $AndroidProjectPath
    $bridge = Join-Path $androidRoot 'scripts/usb-api.cjs'
    if ($node -and (Test-Path -LiteralPath $bridge) -and (Test-Path -LiteralPath (Join-Path $androidRoot 'local.properties'))) {
        $listener = Get-NetUDPEndpoint -LocalPort 38001 -ErrorAction SilentlyContinue
        if (-not $listener) {
            $stateDirectory = Join-Path $PSScriptRoot '.docker'
            New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null
            $apk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Natzumi-Logistica-Actualizada.apk'
            $process = Start-Process -FilePath $node.Source -ArgumentList @(('"' + $bridge + '"'), ('"' + $apk + '"')) `
                -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
                -RedirectStandardOutput (Join-Path $stateDirectory 'usb-api.out.log') `
                -RedirectStandardError (Join-Path $stateDirectory 'usb-api.err.log')
            $process.Id | Set-Content -LiteralPath (Join-Path $stateDirectory 'usb-api.pid')
        }
    }
    Write-Host 'Web lista: http://localhost:3001'
    Write-Host 'API compartida: http://localhost:8001'
    Write-Host 'PostgreSQL para pgAdmin: localhost:5433'
} finally {
    Pop-Location
}
