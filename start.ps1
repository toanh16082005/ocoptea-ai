<#
.SYNOPSIS
    Script khởi chạy nhanh OCOPTea AI ở môi trường Local (Python FastAPI/LangGraph/ChromaDB + React).
.DESCRIPTION
    Tự động kiểm tra bản build React (`frontend/dist`), khởi chạy Backend FastAPI cổng 8000
    (kết nối LangGraph StateGraph + ChromaDB Vector DB + SQLite ACID).
    Tham số `-Dev` nếu muốn chạy thêm Vite Dev Server cổng 5173 song song.
#>
param(
    [switch]$Dev
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RootDir

Write-Host "==================================================================" -ForegroundColor Green
Write-Host "  OCOPTea AI — Dual-Runtime Local Launcher (FastAPI + LangGraph)" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Green

$DistIndex = Join-Path $RootDir "frontend\dist\index.html"
if (-not (Test-Path $DistIndex)) {
    Write-Host "[1/2] Chưa có bản build Frontend -> Đang chạy npm run build..." -ForegroundColor Yellow
    Push-Location (Join-Path $RootDir "frontend")
    npm run build
    Pop-Location
}

if ($Dev) {
    Write-Host "[DEV MODE] Khởi chạy Vite Dev (5173) và FastAPI Backend (8000)..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$RootDir\frontend'; npm run dev"
}

Write-Host ""
Write-Host "  Web Khách hàng   : http://127.0.0.1:8000" -ForegroundColor Cyan
Write-Host "  Quản trị HTX     : http://127.0.0.1:8000/#/admin" -ForegroundColor Cyan
Write-Host "  Health / Runtime : http://127.0.0.1:8000/api/health" -ForegroundColor Cyan
Write-Host "  Swagger API Docs : http://127.0.0.1:8000/docs" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Green

python run_demo.py
