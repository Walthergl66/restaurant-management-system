$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$config = Join-Path $PSScriptRoot '.env.dev'
$compose = Join-Path $PSScriptRoot 'compose.dev.yml'

if (-not (Test-Path -LiteralPath $config)) {
    throw 'Falta database/.env.dev. Copia database/.env.dev.example y configura DB_PASSWORD.'
}

$values = @{}
foreach ($line in Get-Content -LiteralPath $config -Encoding UTF8) {
    if ($line -match '^\s*(DB_NAME|DB_USER|DB_PASSWORD|DB_PORT)=(.*)$') {
        $values[$Matches[1]] = $Matches[2].Trim()
    }
}

foreach ($key in @('DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_PORT')) {
    if (-not $values[$key]) {
        throw "Falta $key en database/.env.dev."
    }
}
if ($values.DB_PASSWORD -eq 'cambia-esta-clave') {
    throw 'Cambia DB_PASSWORD en database/.env.dev antes de iniciar PostgreSQL.'
}
if ($values.DB_PORT -notmatch '^\d+$' -or [int]$values.DB_PORT -lt 1 -or [int]$values.DB_PORT -gt 65535) {
    throw 'DB_PORT debe ser un puerto TCP entre 1 y 65535.'
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'No se encontró Docker. Instala e inicia Docker Desktop.'
}

$overrides = @{
    DB_HOST = '127.0.0.1'
    DB_PORT = $values.DB_PORT
    DB_NAME = $values.DB_NAME
    DB_USER = $values.DB_USER
    DB_PASSWORD = $values.DB_PASSWORD
    DB_SSLMODE = 'disable'
    SPRING_PROFILES_ACTIVE = 'dev'
}
$previous = @{}
foreach ($key in $overrides.Keys) {
    $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
    [Environment]::SetEnvironmentVariable($key, $overrides[$key], 'Process')
}

try {
    & docker compose --env-file $config -f $compose up -d --wait
    if ($LASTEXITCODE -ne 0) {
        throw 'No se pudo iniciar PostgreSQL de desarrollo. Comprueba Docker Desktop y el puerto DB_PORT.'
    }

    Push-Location (Join-Path $root 'backend')
    try {
        & .\mvnw.cmd spring-boot:run
        if ($LASTEXITCODE -ne 0) {
            throw 'El backend terminó con un error. Revisa el mensaje de Maven y Spring Boot.'
        }
    }
    finally {
        Pop-Location
    }
}
finally {
    foreach ($key in $overrides.Keys) {
        [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
    }
}
