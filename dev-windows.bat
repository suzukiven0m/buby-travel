<# :
@echo off
rem Versione per Windows di dev.sh: avvia DB + backend (:8000) + frontend (:5173). Ctrl-C ferma tutto.
rem Si lancia con doppio clic, da cmd (dev-windows.bat) o da PowerShell (./dev-windows.bat).
rem Trucco: per cmd la prima riga e' un'etichetta, per PowerShell l'inizio di un commento.
rem Cosi' cmd esegue solo queste righe, che passano il resto del file a PowerShell
rem senza il blocco degli script .ps1.
set "DEV_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Get-Content -LiteralPath $env:DEV_FILE -Raw -Encoding UTF8)"
exit /b %errorlevel%
#>

$root = Split-Path -Parent $env:DEV_FILE
Set-Location $root

# true se qualcuno ascolta sulla porta
function InAscolto($porta) {
    [bool](Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue)
}

function DockerAcceso {
    docker info *> $null
    return $LASTEXITCODE -eq 0
}

# database
if (-not (InAscolto 5432)) {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Host "AVVISO: Docker non trovato, il database non parte." -ForegroundColor Yellow
    } else {
        if (-not (DockerAcceso)) {
            Write-Host "Docker spento, lo apro..."
            Start-Process "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
            for ($i = 0; $i -lt 60; $i++) { if (DockerAcceso) { break }; Start-Sleep 2 }
        }
        docker start buby-postgres *> $null
        if ($LASTEXITCODE -ne 0) {
            Write-Host "AVVISO: non riesco ad avviare buby-postgres (container mancante?)" -ForegroundColor Yellow
        }
        for ($i = 0; $i -lt 15; $i++) { if (InAscolto 5432) { break }; Start-Sleep 1 }
    }
}

# venv python (su Windows il python sta in Scripts, non in bin)
# se manca lo creo; se backend/requirements.txt è cambiato dopo un pull reinstallo i pacchetti
$python = Join-Path $root ".venv\Scripts\python.exe"
$reqInstallati = Join-Path $root ".venv\.requisiti-installati"
$usaUv = [bool](Get-Command uv -ErrorAction SilentlyContinue)
if (-not (Test-Path $python)) {
    Write-Host "venv mancante, lo creo..."
    if ($usaUv) {
        uv venv .venv
    } elseif (Get-Command py -ErrorAction SilentlyContinue) {
        py -3 -m venv .venv
    } elseif (Get-Command python -ErrorAction SilentlyContinue) {
        python -m venv .venv
    }
    if (-not (Test-Path $python)) {
        Write-Host "ERRORE: non riesco a creare il venv. Installa Python 3 da python.org e riprova." -ForegroundColor Red
        exit 1
    }
}
if (-not (Test-Path $reqInstallati) -or
    (Get-Item "backend\requirements.txt").LastWriteTime -gt (Get-Item $reqInstallati).LastWriteTime) {
    Write-Host "Installo i pacchetti del backend..."
    if ($usaUv) {
        uv pip install --python $python -r backend\requirements.txt
    } else {
        & $python -m pip install -r backend\requirements.txt
    }
    if ($LASTEXITCODE -ne 0) { exit 1 }
    New-Item -ItemType File -Force $reqInstallati | Out-Null
}

if (-not (Test-Path "backend\.env")) {
    Copy-Item "backend\.env.example" "backend\.env"
    Write-Host "AVVISO: creato backend\.env da .env.example, controlla DATABASE_URL." -ForegroundColor Yellow
}

# pacchetti del frontend: installo se mancano o se package-lock.json è cambiato dopo un pull
$lockInstallato = "frontend\node_modules\.package-lock.json"
if (-not (Test-Path $lockInstallato) -or
    (Get-Item "frontend\package-lock.json").LastWriteTime -gt (Get-Item $lockInstallato).LastWriteTime) {
    Write-Host "Installo i pacchetti del frontend..."
    Push-Location frontend
    npm ci   # ci non modifica package-lock.json
    $esito = $LASTEXITCODE
    Pop-Location
    if ($esito -ne 0) { exit 1 }
}

foreach ($porta in 8000, 5173) {
    if (InAscolto $porta) {
        Write-Host "ERRORE: porta $porta già occupata. Chiudi il programma che la usa e riprova." -ForegroundColor Red
        exit 1
    }
}

$backend = Start-Process $python -ArgumentList "-m", "uvicorn", "app.main:app", "--reload" `
    -WorkingDirectory "$root\backend" -NoNewWindow -PassThru
$frontend = Start-Process "npm.cmd" -ArgumentList "run", "dev", "--", "--strictPort" `
    -WorkingDirectory "$root\frontend" -NoNewWindow -PassThru

Write-Host ""
Write-Host "Backend:  http://localhost:8000/docs"
Write-Host "Frontend: http://localhost:5173"
Write-Host "Ctrl-C per fermare tutto."
Write-Host ""

try {
    # controllo ogni 2 secondi se uno dei due è morto
    while (-not $backend.HasExited -and -not $frontend.HasExited) { Start-Sleep 2 }
    Write-Host "Uno dei due si è fermato, chiudo anche l'altro."
} finally {
    # /T ferma anche i figli (vite parte sotto npm, il worker sotto il reloader di uvicorn)
    foreach ($p in $backend, $frontend) {
        if (-not $p.HasExited) { taskkill /PID $p.Id /T /F *> $null }
    }
}
